import { createHash, randomBytes, timingSafeEqual } from "crypto";

export function hashFlag(flag: string, salt: string): string {
  return createHash("sha256")
    .update(salt + flag.trim())
    .digest("hex");
}
export function newSalt(): string {
  return randomBytes(16).toString("hex");
}
export function verifyFlag(
  candidate: string,
  salt: string,
  expectedHash: string,
): boolean {
  const a = Buffer.from(hashFlag(candidate, salt), "hex");
  const b = Buffer.from(expectedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
