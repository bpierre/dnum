import type {
  AliasedOptions,
  Decimals,
  Dnum,
  Numberish,
  Rounding,
} from "./types";

import { assertDecimals, from, setDecimals } from "./dnum";
import { divideAndRound, powerOfTen } from "./utils";

export function add(
  num1: Numberish,
  num2: Numberish,
  decimals?: Decimals,
): Dnum {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return setDecimals(
    [num1_[0] + num2_[0], num1_[1]],
    decimals ?? (Array.isArray(num1) ? num1[1] : num1_[1]),
  );
}

export function subtract(
  num1: Numberish,
  num2: Numberish,
  decimals?: Decimals,
): Dnum {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return setDecimals(
    [num1_[0] - num2_[0], num1_[1]],
    decimals ?? (Array.isArray(num1) ? num1[1] : num1_[1]),
  );
}

export function multiply(
  num1: Numberish,
  num2: Numberish,
  optionsOrDecimals: AliasedOptions<{
    decimals?: Decimals;
    rounding?: Rounding;
  }, "decimals"> = {},
): Dnum {
  const options = typeof optionsOrDecimals === "number"
    ? { decimals: optionsOrDecimals }
    : optionsOrDecimals;
  options.rounding ??= "ROUND_HALF";

  const left = from(num1);
  const right = from(num2);
  const decimals = options.decimals
    ?? (Array.isArray(num1) ? left[1] : Math.max(left[1], right[1]));
  const productDecimals = left[1] + right[1];
  return setDecimals(
    [left[0] * right[0], productDecimals === 0 ? left[1] : productDecimals],
    decimals,
    { rounding: options.rounding },
  );
}

export function divide(
  num1: Numberish,
  num2: Numberish,
  optionsOrDecimals: AliasedOptions<{
    decimals?: Decimals;
    rounding?: Rounding;
  }, "decimals"> = {},
): Dnum {
  const options = typeof optionsOrDecimals === "number"
    ? { decimals: optionsOrDecimals }
    : optionsOrDecimals;
  options.rounding ??= "ROUND_HALF";

  const left = from(num1);
  const right = from(num2);
  const decimals = options.decimals
    ?? (Array.isArray(num1) ? left[1] : Math.max(left[1], right[1]));
  assertDecimals(decimals);
  if (right[0] === 0n) throw new Error("dnum: division by zero");

  // Scale the exact ratio to the requested precision before rounding once.
  const shift = (right[1] - left[1]) + decimals;
  const numerator = shift > 0 ? left[0] * powerOfTen(shift) : left[0];
  const denominator = shift < 0 ? right[0] * powerOfTen(-shift) : right[0];
  // Preserve the left tuple's signed zero when all three scales are zero.
  const scale = decimals === 0 && left[1] === 0 && right[1] === 0
    ? left[1]
    : decimals;
  return [divideAndRound(numerator, denominator, options.rounding), scale];
}

export function remainder(
  num1: Numberish,
  num2: Numberish,
  decimals?: Decimals,
): Dnum {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return setDecimals(
    [num1_[0] % num2_[0], num1_[1]],
    decimals ?? (Array.isArray(num1) ? num1[1] : num1_[1]),
  );
}

export function compare(num1: Numberish, num2: Numberish): 1 | -1 | 0 {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return num1_[0] > num2_[0] ? 1 : num1_[0] < num2_[0] ? -1 : 0;
}

export function equal(num1: Numberish, num2: Numberish): boolean {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return num1_[0] === num2_[0];
}

export function greaterThan(num1: Numberish, num2: Numberish): boolean {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return num1_[0] > num2_[0];
}

export function greaterThanOrEqual(num1: Numberish, num2: Numberish): boolean {
  return !lessThan(num1, num2);
}

export function lessThan(num1: Numberish, num2: Numberish): boolean {
  const [num1_, num2_] = normalizePairAndDecimals(num1, num2);
  return num1_[0] < num2_[0];
}

export function lessThanOrEqual(num1: Numberish, num2: Numberish): boolean {
  return !greaterThan(num1, num2);
}

export function abs(num: Numberish, decimals?: Decimals): Dnum {
  const [valueIn, decimalsIn] = from(num);
  if (decimals === undefined) decimals = decimalsIn;

  let valueAbs = valueIn;
  if (valueAbs < 0n) {
    valueAbs = -valueAbs;
  }

  return setDecimals([valueAbs, decimalsIn], decimals);
}

export function floor(num: Numberish, decimals?: Decimals): Dnum {
  return round(num, { decimals, rounding: "ROUND_DOWN" });
}

export function ceil(num: Numberish, decimals?: Decimals): Dnum {
  return round(num, { decimals, rounding: "ROUND_UP" });
}

export function round(
  num: Numberish,
  optionsOrDecimals: AliasedOptions<{
    decimals?: Decimals;
    rounding?: Rounding;
  }, "decimals"> = {},
): Dnum {
  const options = typeof optionsOrDecimals === "number"
    ? { decimals: optionsOrDecimals }
    : optionsOrDecimals;
  options.rounding ??= "ROUND_HALF";

  const numIn = from(num);
  return setDecimals(
    setDecimals(numIn, 0, { rounding: options.rounding }), // setDecimals() uses divideAndRound() internally
    options.decimals === undefined ? numIn[1] : options.decimals,
  );
}

// Scale only the smaller operand. The caller applies any output precision.
function normalizePairAndDecimals(
  num1: Numberish,
  num2: Numberish,
): readonly [Dnum, Dnum] {
  const left = from(num1);
  const right = from(num2);
  const diff = left[1] - right[1];
  if (diff === 0) return [left, right];
  if (diff > 0) return [left, [right[0] * powerOfTen(diff), left[1]]];
  return [[left[0] * powerOfTen(-diff), right[1]], right];
}
