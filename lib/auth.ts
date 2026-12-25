import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const AUTH_COOKIE = "trade_auth";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;

const MAX_LOGIN_FAILURES = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const loginFailures = new Map<string, { count: number; resetAt: number }>();

function safeEqual(a: string, b: string): boolean {
  // Hashing gives timingSafeEqual the equal lengths it requires
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/** Session value: `<expiry in ms>.<HMAC of the expiry>`. Null without AUTH_SECRET. */
export function createSession(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const expiresAt = String(Date.now() + SESSION_MAX_AGE_S * 1000);
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export async function isAuthenticated(): Promise<boolean> {
  const secret = process.env.AUTH_SECRET;
  const session = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!secret || !session) return false;

  const [expiresAt, signature = ""] = session.split(".");
  return (
    safeEqual(signature, sign(expiresAt, secret)) &&
    Number(expiresAt) > Date.now()
  );
}

export function isCorrectPassword(password: unknown, expected: string) {
  return typeof password === "string" && safeEqual(password, expected);
}

/** Counts a login attempt; false once the client has too many recent failures. */
export function registerLoginAttempt(client: string): boolean {
  const now = Date.now();
  for (const [key, entry] of loginFailures) {
    if (entry.resetAt <= now) loginFailures.delete(key);
  }

  const entry = loginFailures.get(client) ?? {
    count: 0,
    resetAt: now + LOGIN_WINDOW_MS,
  };
  if (entry.count >= MAX_LOGIN_FAILURES) return false;
  entry.count++;
  loginFailures.set(client, entry);
  return true;
}

export function clearLoginAttempts(client: string): void {
  loginFailures.delete(client);
}
