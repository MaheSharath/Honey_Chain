import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createSessionForUser,
  generateOtpCode,
  hashPassword,
  readDb,
  SESSION_COOKIE_NAME,
  toPublicUser,
  writeDb,
} from "@/lib/serverDb";
import { UserRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role?: UserRole;
      fullName?: string;
      username?: string;
      labName?: string;
      phone?: string;
      email?: string;
      password?: string;
      confirmPassword?: string;
    };

    const role = body.role;
    const fieldErrors: Record<string, string> = {};

    if (role !== "farmer" && role !== "aggregator" && role !== "lab") {
      return NextResponse.json({ error: "Invalid role selected" }, { status: 400 });
    }

    const fullName = body.fullName?.trim() || "";
    if (fullName.length < 2) {
      fieldErrors.fullName = "Full name is required";
    }

    const password = body.password || "";
    if (password.length < 8) {
      fieldErrors.password = "Password must be at least 8 characters";
    }
    if (body.confirmPassword !== password) {
      fieldErrors.confirmPassword = "Passwords do not match";
    }

    const db = readDb();
    let normalizedPhone: string | undefined;
    let normalizedEmail: string | undefined;
    let normalizedUsername: string | undefined;
    let labName: string | undefined;

    if (role === "farmer" || role === "aggregator") {
      normalizedUsername = body.username?.trim() || "";
      if (normalizedUsername.length < 3) {
        fieldErrors.username = "Username must be at least 3 characters";
      } else if (
        db.users.some(
          (u) => u.username?.toLowerCase() === normalizedUsername!.toLowerCase()
        )
      ) {
        fieldErrors.username = "Username is already taken";
      }

      const rawPhone = (body.phone || "").replace(/\D/g, "");
      const tenDigit =
        rawPhone.length === 12 && rawPhone.startsWith("91")
          ? rawPhone.slice(2)
          : rawPhone;

      if (!/^[6-9]\d{9}$/.test(tenDigit)) {
        fieldErrors.phone = "Enter a valid 10-digit Indian phone number";
      } else {
        normalizedPhone = `+91${tenDigit}`;
        if (db.users.some((u) => u.phone === normalizedPhone && u.role === role)) {
          fieldErrors.phone = "Phone number already registered for this role";
        }
      }
    } else {
      labName = body.labName?.trim() || "";
      if (labName.length < 2) {
        fieldErrors.labName = "Lab name is required";
      }
      normalizedEmail = body.email?.trim().toLowerCase() || "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        fieldErrors.email = "Enter a valid email address";
      } else if (
        db.users.some((u) => u.email === normalizedEmail && u.role === "lab")
      ) {
        fieldErrors.email = "Email is already registered";
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json(
        { error: "Please fix the highlighted fields", fieldErrors },
        { status: 400 }
      );
    }

    const userId = `usr_${crypto.randomBytes(6).toString("hex")}`;
    const nowIso = new Date().toISOString();

    const newUser = {
      id: userId,
      role,
      fullName,
      username: normalizedUsername,
      labName,
      phone: normalizedPhone,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      verified: false,
      language: "en" as const,
      createdAt: nowIso,
    };

    db.users.push(newUser);

    const otpCode = generateOtpCode();
    const nowMs = Date.now();
    db.otps = db.otps.filter((o) => o.userId !== userId);
    db.otps.push({
      userId,
      code: otpCode,
      expiresAt: nowMs + 10 * 60 * 1000,
      lastSentAt: nowMs,
    });

    const sessionToken = createSessionForUser(db, userId);
    writeDb(db);

    const res = NextResponse.json(
      {
        user: toPublicUser(newUser),
        demoOtp: otpCode,
        otpExpiresAt: nowMs + 10 * 60 * 1000,
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed" },
      { status: 500 }
    );
  }
}
