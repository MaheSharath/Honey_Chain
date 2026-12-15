import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  SESSION_COOKIE_NAME,
  toPublicUser,
  writeDb,
} from "@/lib/serverDb";
import { LanguageCode } from "@/lib/types";

export async function GET() {
  const { db, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  let demoOtp: string | undefined;
  let otpExpiresAt: number | undefined;
  let cooldownRemaining = 0;

  if (!user.verified) {
    const otp = db.otps.find((o) => o.userId === user.id);
    if (otp) {
      demoOtp = otp.code;
      otpExpiresAt = otp.expiresAt;
      const elapsed = Math.floor((Date.now() - otp.lastSentAt) / 1000);
      if (elapsed < 30) cooldownRemaining = 30 - elapsed;
    }
  }

  return NextResponse.json({
    user: toPublicUser(user),
    demoOtp,
    otpExpiresAt,
    cooldownRemaining,
  });
}

export async function PATCH(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = (await req.json()) as { language?: LanguageCode };
  if (
    body.language !== "en" &&
    body.language !== "hi" &&
    body.language !== "te"
  ) {
    return NextResponse.json({ error: "Invalid language" }, { status: 400 });
  }

  user.language = body.language;
  writeDb(db);
  return NextResponse.json({ user: toPublicUser(user) });
}

export async function DELETE() {
  const { db, sessionToken } = await getAuthenticatedUser();
  if (sessionToken) {
    db.sessions = db.sessions.filter((s) => s.token !== sessionToken);
    writeDb(db);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
