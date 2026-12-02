import { createHmac } from "node:crypto";

export function normalizeThaiNationalId(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

export function isValidThaiNationalId(value: unknown) {
  const digits = normalizeThaiNationalId(value);
  if (!/^\d{13}$/.test(digits)) return false;

  const weightedSum = [...digits.slice(0, 12)].reduce(
    (sum, digit, index) => sum + Number(digit) * (13 - index),
    0,
  );
  return (11 - (weightedSum % 11)) % 10 === Number(digits[12]);
}

export function hashThaiNationalId(value: unknown, secret: string) {
  const digits = normalizeThaiNationalId(value);
  if (!isValidThaiNationalId(digits)) {
    throw new Error("เลขประจำตัวประชาชนไม่ถูกต้อง");
  }
  if (secret.length < 32) {
    throw new Error(
      "NATIONAL_ID_HMAC_SECRET must contain at least 32 characters",
    );
  }
  return createHmac("sha256", secret).update(digits).digest("hex");
}
