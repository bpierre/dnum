import { describe, expect, it } from "bun:test";
import { divide, multiply } from "../src";

describe("arithmetic precision", () => {
  it("rounds products after multiplication rather than rounding the inputs", () => {
    expect(multiply([149n, 2], [149n, 2], 0)).toEqual([2n, 0]);
    expect(multiply([-149n, 2], [149n, 2], 0)).toEqual([-2n, 0]);
  });

  it("rounds the exact quotient once at the output precision", () => {
    const divisor = [2000n, 3] as const;
    for (
      const [rounding, positive, negative] of [
        ["ROUND_HALF", 1n, -1n],
        ["ROUND_UP", 2n, -1n],
        ["ROUND_DOWN", 1n, -2n],
      ] as const
    ) {
      expect(divide([2999n, 3], divisor, { decimals: 0, rounding })).toEqual([
        positive,
        0,
      ]);
      expect(divide([-2999n, 3], divisor, { decimals: 0, rounding })).toEqual([
        negative,
        0,
      ]);
    }
  });

  it("gives equivalent tuples the same result around half-integer boundaries", () => {
    for (const sign of [-1n, 1n]) {
      for (
        const [value, expected] of [[2999n, 1n], [3000n, 2n], [
          3001n,
          2n,
        ]] as const
      ) {
        for (const scale of [3, 4, 18]) {
          const factor = 10n ** BigInt(scale - 3);
          expect(divide([value * factor, scale], [sign * 2000n, 3], 0))
            .toEqual([sign * expected, 0]);
        }
      }
    }
  });

  it("retains the left tuple's signed zero precision", () => {
    expect(Object.is(multiply([123n, -0], [7n, 0], 0)[1], -0)).toBe(true);
    expect(Object.is(divide([123n, -0], [7n, 0], 0)[1], -0)).toBe(true);
  });
});
