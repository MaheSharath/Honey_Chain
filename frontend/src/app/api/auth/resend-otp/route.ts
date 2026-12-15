import { NextResponse } from "next/server";
import {
  generateOtpCode,
  getAuthenticatedUser,
  writeDb,
} from "@/lib/serverDb";

export async function POST() {
  try {
    const { db, user } = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const nowMs = Date.now();
    const existing = db.otps.find((o) => o.userId === user.id);
    if (existing) {
      const elapsedSec = Math.floor((nowMs - existing.lastSentAt) / 1000);
      if (elapsedSec < 30) {
        const retryAfter = 30 - elapsedSec;
        return NextResponse.json(
          {
            error: `Please wait ${retryAfter}s before requesting another code.`,
            retryAfter,
          },
          { status: 429 }
        );
      }
    }

    const code = generateOtpCode();
    const expiresAt = nowMs + 10 * 60 * 1000;
    db.otps = db.otps.filter((o) => o.userId !== user.id);
    db.otps.push({
      userId: user.id,
      code,
      expiresAt,
      lastSentAt: nowMs,
    });
    writeDb(db);

    return NextResponse.json({
      demoOtp: code,
      otpExpiresAt: expiresAt,
      cooldownSeconds: 30,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to resend OTP" },
      { status: 500 }
    );
  }
}
