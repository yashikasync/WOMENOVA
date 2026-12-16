import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export const token = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export function safeEquals(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function encodePassword(value: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(value, salt, 64).toString('hex');
}
export function verifiesPassword(value: string, encoded: string) {
  const [salt, expected] = encoded.split(':');
  return safeEquals(expected, scryptSync(value, salt, 64).toString('hex'));
}
export const sign = (secret: string, input: string | Buffer) => createHmac('sha256', secret).update(input).digest('hex');
