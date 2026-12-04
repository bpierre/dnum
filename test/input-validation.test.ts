import { describe, expect, it } from "bun:test";
import {
  equalizeDecimals,
  from,
  fromJSON,
  isDnum,
  setDecimals,
  toJSON,
} from "../src";

describe("scientific notation", () => {
  it.each([
    ["1e0", "1"],
    ["1E2", "100"],
    ["-1.e-2", "-.01"],
    ["-.50E+1", "-5"],
    ["001.2000e-2", ".012"],
    ["-0.00E-10", "0"],
    ["900719925474099312345e-3", "900719925474099312.345"],
    ["1.234e+1", "12.34"],
    ["-1e-30", "-0." + "0".repeat(29) + "1"],
  ])(
    "parses %s exactly at automatic and explicit precision",
    (input, plain) => {
      for (const decimals of [true, 0, 1, 2, 18, 30] as const) {
        expect(from(input, decimals)).toEqual(from(plain, decimals));
      }
    },
  );

  it.each(["1example", "1e2e4", "1e", "1e+", "1e2.5", "1e0x10", "1e2\n"])(
    "rejects the entire malformed input %j",
    (value) => expect(() => from(value)).toThrow("incorrect number"),
  );

  it("checks the exponent before expanding the coefficient", () => {
    expect(from("1e-1000000")).toEqual([1n, 1_000_000]);
    expect(from("0e1000000")).toEqual([0n, 0]);
    for (const input of ["1e1000001", "1e-1000001", "1e99999999999999999999"]) {
      expect(() => from(input)).toThrow(RangeError);
    }
  });
});

describe("Dnum validation", () => {
  it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid scale %s at construction and before same-scale returns",
    (scale) => {
      const tuple = [10n, scale] as const;
      expect(isDnum(tuple)).toBe(false);
      expect(() => from(tuple)).toThrow();
      expect(() => from("0e0", scale)).toThrow(RangeError);
      expect(() => from("1.2", scale)).toThrow(RangeError);
      expect(() => setDecimals(tuple, scale)).toThrow();
      expect(() => setDecimals([10n, 0], scale)).toThrow(RangeError);
      expect(() => equalizeDecimals([], scale)).toThrow(RangeError);
      expect(() => toJSON(tuple)).toThrow();
    },
  );

  it.each([
    "\"12\"",
    "{}",
    "[\"1\"]",
    "[\"1\",0,2]",
    "[12,0]",
    "[9007199254740993,0]",
    "[\"\",0]",
    "[\"1.2\",0]",
    "[\"0xff\",0]",
    "[\" 1\",0]",
    "[\"1\",\"0\"]",
    "[\"1\",null]",
    "[\"1\",-1]",
    "[\"1\",1.5]",
    "[\"1\",9007199254740992]",
  ])("rejects malformed wire data %s", (json) => {
    expect(() => fromJSON(json)).toThrow();
  });

  it("preserves large signed coefficients and stored scale", () => {
    for (
      const value of [
        0n,
        900719925474099312345678900n,
        -900719925474099312345678900n,
      ]
    ) {
      const tuple = [value, 25] as const;
      expect(fromJSON(toJSON(tuple))).toEqual(tuple);
    }
  });
});
