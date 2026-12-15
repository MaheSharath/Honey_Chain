import { NextRequest, NextResponse } from "next/server";
import {
  createSessionForUser,
  generateOtpCode,
  readDb,
  SESSION_COOKIE_NAME,
  toPublicUser,
  verifyPassword,
  writeDb,
} from "@/lib/serverDb";
import { UserRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role?: UserRole;
      phone?: string;
      email?: string;
      password?: string;
    };

    const role = body.role;
    if (role !== "farmer" && role !== "aggregator" && role !== "lab") {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const password = body.password || "";
    const fieldErrors: Record<string, string> = {};

    if (!password) {
      fieldErrors.password = "Password is required";
    }

    const db = readDb();
    let matchedUser = undefined;

    if (role === "farmer" || role === "aggregator") {
      const digits = (body.phone || "").replace(/\D/g, "");
      const tenDigit =
        digits.length === 12 && digits.startsWith("91")
          ? digits.slice(2)
          : digits;
      if (!/^[6-9]\d{9}$/.test(tenDigit)) {
        fieldErrors.phone = "Enter a valid 10-digit Indian phone number";
      } else {
        const formatted = `+91${tenDigit}`;
        matchedUser = db.users.find(
          (u) => u.role === role && u.phone === formatted
        );
      }
    } else {
      const email = body.email?.trim().toLowerCase() || "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        fieldErrors.email = "Enter a valid email address";
      } else {
        matchedUser = db.users.find((u) => u.role === "lab" && u.email === email);
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json(
        { error: "Please fix the highlighted fields", fieldErrors },
        { status: 400 }
      );
    }

    if (!matchedUser || !verifyPassword(password, matchedUser.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid credentials for the selected role" },
        { status: 401 }
      );
    }

    let demoOtp: string | undefined;
    let otpExpiresAt: number | undefined;
    if (!matchedUser.verified) {
      const nowMs = Date.now();
      const existingOtp = db.otps.find(
        (o) => o.userId === matchedUser!.id && o.expiresAt > nowMs
      );
      if (existingOtp) {
        demoOtp = existingOtp.code;
        otpExpiresAt = existingOtp.expiresAt;
      } else {
        demoOtp = generateOtpCode();
        otpExpiresAt = nowMs + 10 * 60 * 1000;
        db.otps = db.otps.filter((o) => o.userId !== matchedUser!.id);
        db.otps.push({
          userId: matchedUser.id,
          code: demoOtp,
          expiresAt: otpExpiresAt,
          lastSentAt: nowMs,
        });
      }
    }

    const sessionToken = createSessionForUser(db, matchedUser.id);
    writeDb(db);

    const res = NextResponse.json({
      user: toPublicUser(matchedUser),
      demoOtp,
      otpExpiresAt,
    });

    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sign in failed" },
      { status: 500 }
    );
  }
}
