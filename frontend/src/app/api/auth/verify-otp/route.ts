import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser, toPublicUser, writeDb } from "@/lib/serverDb";

export async function POST(req: NextRequest) {
  try {
    const { db, user } = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = (await req.json()) as { code?: string };
    const code = (body.code || "").trim();

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter the 6-digit verification code" },
        { status: 400 }
      );
    }

    const otp = db.otps.find((o) => o.userId === user.id);
    if (!otp) {
      return NextResponse.json(
        { error: "No active code found. Request a new code." },
        { status: 400 }
      );
    }

    if (Date.now() > otp.expiresAt) {
      return NextResponse.json(
        { error: "Verification code expired. Please resend a new code." },
        { status: 400 }
      );
    }

    if (otp.code !== code) {
      return NextResponse.json(
        { error: "Incorrect 6-digit code. Please try again." },
        { status: 400 }
      );
    }

    user.verified = true;
    db.otps = db.otps.filter((o) => o.userId !== user.id);
    writeDb(db);

    return NextResponse.json({ user: toPublicUser(user) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "OTP verification failed" },
      { status: 500 }
    );
  }
}
