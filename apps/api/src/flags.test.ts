import { describe, it, expect } from "vitest";
import { hashFlag, verifyFlag, newSalt } from "./flags";

describe("flag verification", () => {
  const salt = newSalt();
  const hash = hashFlag("TSUKUYOMI{test}", salt);
  it("accepts the right flag", () =>
    expect(verifyFlag("TSUKUYOMI{test}", salt, hash)).toBe(true));
  it("rejects a wrong flag", () =>
    expect(verifyFlag("TSUKUYOMI{nope}", salt, hash)).toBe(false));
  it("trims whitespace", () =>
    expect(verifyFlag("  TSUKUYOMI{test} ", salt, hash)).toBe(true));
});
