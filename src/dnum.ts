import type {
  AliasedOptions,
  Decimals,
  Dnum,
  Numberish,
  Rounding,
  Value,
} from "./types";

import {
  abs,
  ceilToPower,
  divideAndRound,
  floorToPower,
  powerOfTen,
  roundToPower,
  splitNumber,
} from "./utils";

function isValidDecimals(decimals: number) {
  return Number.isSafeInteger(decimals) && decimals >= 0;
}

export function assertDecimals(decimals: number): void {
  if (!isValidDecimals(decimals)) {
    throw new RangeError("dnum: decimals must be a nonnegative safe integer");
  }
}

export function isDnum(value: unknown): value is Dnum {
  return (
    Array.isArray(value)
    && value.length === 2
    && typeof value[0] === "bigint"
    && isValidDecimals(value[1])
  );
}

export function assertDnum(value: unknown): asserts value is Dnum {
  if (!isDnum(value)) {
    throw new TypeError(
      "dnum: expected a [bigint, nonnegative safe integer] tuple",
    );
  }
}

const NUM_RE = /^-?(?:[0-9]+|[0-9]*\.[0-9]+)$/;
const SCIENTIFIC_RE = /^(-?)([0-9]+(?:\.[0-9]*)?|\.[0-9]+)[eE]([+-]?[0-9]+)$/;
const MAX_EXPONENT = 1_000_000;

function fromScientific(value: string, decimals: number | true): Dnum {
  const match = SCIENTIFIC_RE.exec(value);
  if (!match) throw new Error(`dnum: incorrect number (${value})`);

  const [, sign, mantissa, exponentText] = match;
  const exponent = Number(exponentText);
  if (Math.abs(exponent) > MAX_EXPONENT) {
    throw new RangeError(`dnum: exponent magnitude exceeds ${MAX_EXPONENT}`);
  }
  const point = mantissa.indexOf(".");
  const fractionLength = point < 0 ? 0 : mantissa.length - point - 1;
  const digits = mantissa.replace(".", "");
  let end = digits.length;
  while (end > 0 && digits[end - 1] === "0") end--;
  if (end === 0) return [0n, decimals === true ? 0 : decimals];

  // Dropping trailing zeros reduces the coefficient and scale together.
  const scale = fractionLength - exponent - (digits.length - end);
  const target = decimals === true ? Math.max(0, scale) : decimals;
  const shift = target - scale;
  const kept = shift < 0 ? Math.max(0, end + shift) : end;
  const coefficient = BigInt(digits.slice(0, kept));
  const result = shift > 0 ? coefficient * powerOfTen(shift) : coefficient;
  return [sign ? -result : result, target];
}

// Based on ethers parseFixed():
// https://github.com/ethers-io/ethers.js/blob/8b62aeff9cce44cbd16ff41f8fc01ebb101f8265/packages/bignumber/src.ts/fixednumber.ts#L70
export function from(
  value: Numberish,
  decimals: number | true = true,
): Dnum {
  if (Array.isArray(value)) {
    assertDnum(value);
    return decimals === true || decimals === value[1]
      ? value
      : setDecimals(value, decimals);
  }
  return fromScalar(String(value), decimals);
}

function fromScalar(value: string, decimals: number | true): Dnum {
  if (decimals !== true) assertDecimals(decimals);
  if (!NUM_RE.test(value)) return fromScientific(value, decimals);

  const negative = value.startsWith("-");
  if (negative) {
    value = value.slice(1);
  }

  const parts = splitNumber(value);
  const whole = parts[0];
  let fraction = parts[1];

  if (decimals === true) {
    decimals = fraction === "0" ? 0 : fraction.length;
  }

  // truncate according to decimals
  fraction = fraction.slice(0, decimals);

  // pad fraction with trailing zeros
  fraction = fraction + "0".repeat(decimals - fraction.length);

  const result = (
    BigInt(whole) * powerOfTen(decimals) + BigInt(fraction)
  ) * (
    negative ? -1n : 1n
  );

  return [result, decimals];
}

export function setValueDecimals(
  value: Value,
  decimalsDiff: Decimals,
  options: { rounding?: Rounding } = {},
): Value {
  options.rounding ??= "ROUND_HALF";

  if (decimalsDiff > 0) {
    return value * powerOfTen(decimalsDiff);
  }

  if (decimalsDiff < 0) {
    return divideAndRound(value, powerOfTen(-decimalsDiff), options.rounding);
  }

  return value;
}

export function setDecimals(
  value: Dnum,
  decimals: Decimals,
  options: { rounding?: Rounding } = {},
): Dnum {
  options.rounding ??= "ROUND_HALF";

  assertDnum(value);
  if (value[1] === decimals) return value;
  assertDecimals(decimals);

  const decimalsDiff = decimals - value[1];
  return [
    setValueDecimals(value[0], decimalsDiff, options),
    decimals,
  ];
}

export function equalizeDecimals(nums: Dnum[], decimals?: number): Dnum[] {
  if (decimals !== undefined) assertDecimals(decimals);
  const decimals_ = decimals
    ?? Math.max(...nums.map(([, decimals]) => decimals), 0);
  return nums.map((num) => setDecimals(num, decimals_));
}

export function toJSON(value: Dnum): string {
  assertDnum(value);
  return JSON.stringify([String(value[0]), value[1]]);
}

export function fromJSON(jsonValue: string): Dnum {
  const tuple: unknown = JSON.parse(jsonValue);
  if (
    !Array.isArray(tuple) || tuple.length !== 2
    || typeof tuple[0] !== "string" || !/^-?[0-9]+$/.test(tuple[0])
  ) {
    throw new TypeError(
      "dnum: expected a JSON tuple with an integer string coefficient",
    );
  }
  assertDecimals(tuple[1]);
  return [BigInt(tuple[0]), tuple[1]];
}

export function toParts(
  dnum: Dnum,
  optionsOrDigits: AliasedOptions<{
    digits?: number; // defaults to decimals
    trailingZeros?: boolean;
    decimalsRounding?: Rounding;
  }, "digits"> = {},
): [
  whole: bigint, // always positive
  fraction: string | null,
] {
  assertDnum(dnum);
  const [value, decimals] = dnum;

  // options.digits can also be passed directly as the second argument
  const options = typeof optionsOrDigits === "number"
    ? { digits: optionsOrDigits }
    : optionsOrDigits;

  const {
    digits = decimals,
    trailingZeros,
    decimalsRounding,
  } = options;

  const decimalsDivisor = powerOfTen(decimals);

  let whole = abs(value / decimalsDivisor);
  const fractionValue = abs(value % decimalsDivisor);

  const roundFn = decimalsRounding === "ROUND_UP"
    ? ceilToPower
    : decimalsRounding === "ROUND_DOWN"
    ? floorToPower
    : roundToPower;

  let fraction = String(
    roundFn(
      BigInt(
        // prefix with 1 to keep the leading zeros
        "1"
          // leading zeros
          + "0".repeat(
            Math.max(
              0,
              String(decimalsDivisor).length - String(fractionValue).length - 1,
            ),
          )
          // non zero numbers
          + String(fractionValue),
      ),
      powerOfTen(Math.max(0, decimals - digits)),
    ),
  );

  // if the 1 prefix has changed to 2, it means that the
  // rounding caused the whole part to be incremented
  if (fraction.startsWith("2")) {
    whole += 1n;
  }

  // remove the leading 1 and extra decimal places (see above)
  fraction = fraction.slice(1, digits + 1);

  // trim or pad with trailing zeros
  fraction = trailingZeros
    ? fraction.padEnd(digits, "0")
    : fraction.replace(/0+$/, "");

  return [
    whole,
    fraction === "" || (BigInt(fraction) === 0n && !trailingZeros)
      ? null
      : fraction,
  ];
}

export function toNumber(
  value: Dnum,
  optionsOrDigits?: Parameters<typeof toParts>[1],
): number {
  return Number(toString(value, optionsOrDigits));
}

export function toString(
  value: Dnum,
  optionsOrDigits?: Parameters<typeof toParts>[1],
): string {
  const [whole, fraction] = toParts(value, optionsOrDigits);
  return (value[0] >= 0n ? "" : "-")
    + whole
    + (fraction ? `.${fraction}` : "");
}
