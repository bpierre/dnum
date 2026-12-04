import { describe, expect, it } from "bun:test";
import { from } from "../src";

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
