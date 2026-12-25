import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  SESSION_MAX_AGE_S,
  clearLoginAttempts,
  createSession,
  isAuthenticated,
  isCorrectPassword,
  registerLoginAttempt,
} from "@/lib/auth";

function clientAddress(request: Request): string {
  // Only the last entry is set by our reverse proxy; earlier ones are client-supplied
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}

export async function POST(request: Request) {
  const { password } = await request.json();
  const correctPassword = process.env.TRADE_PASSWORD;
  const session = createSession();

  if (!correctPassword || !session) {
    return NextResponse.json(
      { error: "TRADE_PASSWORD and AUTH_SECRET must be configured" },
      { status: 500 },
    );
  }

  const client = clientAddress(request);
  if (!registerLoginAttempt(client)) {
    return NextResponse.json(
      { error: "Too many attempts, try again later" },
      { status: 429 },
    );
  }

  if (!isCorrectPassword(password, correctPassword)) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  clearLoginAttempts(client);
  const response = NextResponse.json({ success: true });
  response.cookies.set(AUTH_COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_MAX_AGE_S,
  });
  return response;
}

// Public: the container healthcheck calls it
export async function GET() {
  return NextResponse.json({ authenticated: await isAuthenticated() });
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(AUTH_COOKIE);
  return response;
}
