"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { useAuth } from "@/context/AuthContext";
import { t } from "@/lib/i18n";
import { PublicUserProfile } from "@/lib/types";

export default function VerifyOtpPage() {
  const router = useRouter();
  const {
    user,
    loading,
    demoOtp,
    otpExpiresAt,
    cooldownRemaining,
    language,
    setAuthState,
    signOut,
    showToast,
  } = useAuth();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(cooldownRemaining);
  const [expirySec, setExpirySec] = useState(0);

  useEffect(() => {
    setCooldown(cooldownRemaining);
  }, [cooldownRemaining]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (user.verified) {
      router.replace("/dashboard");
    }
  }, [loading, router, user]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      if (otpExpiresAt) {
        const diff = Math.max(0, Math.floor((otpExpiresAt - Date.now()) / 1000));
        setExpirySec(diff);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [otpExpiresAt]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter a valid 6-digit code");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = (await res.json()) as {
        user?: PublicUserProfile;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || "Verification failed");
        return;
      }

      setAuthState({ user: data.user, demoOtp: null, otpExpiresAt: null });
      showToast("Account verified!");
      router.push("/dashboard");
    } catch {
      setError("Network error verifying code");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-otp", { method: "POST" });
      const data = (await res.json()) as {
        demoOtp?: string;
        otpExpiresAt?: number;
        cooldownSeconds?: number;
        retryAfter?: number;
        error?: string;
      };
      if (!res.ok) {
        if (data.retryAfter) setCooldown(data.retryAfter);
        setError(data.error || "Could not resend code");
        return;
      }
      setAuthState({
        user,
        demoOtp: data.demoOtp ?? null,
        otpExpiresAt: data.otpExpiresAt ?? null,
        cooldownRemaining: data.cooldownSeconds ?? 30,
      });
      setCooldown(data.cooldownSeconds ?? 30);
      showToast("New 6-digit OTP issued");
    } catch {
      setError("Failed to resend OTP");
    } finally {
      setResending(false);
    }
  };

  const mins = Math.floor(expirySec / 60);
  const secs = String(expirySec % 60).padStart(2, "0");

  return (
    <AuthCard subtitle={t(language, "verifyOtpSubtitle")}>
      <div className="space-y-4">
        {demoOtp && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-center text-xs font-semibold text-amber-900 space-y-2">
            <div>
              Demo mode, code:{" "}
              <span className="font-mono text-sm tracking-widest">
                {demoOtp}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCode(demoOtp)}
              className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              Auto-fill Demo Code
            </button>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="otp-code"
                className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
              >
                6-Digit Code
              </label>
              {otpExpiresAt && (
                <span className="font-mono text-xs text-neutral-500">
                  Expires {mins}:{secs}
                </span>
              )}
            </div>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="123456"
              className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-neutral-900 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting
              ? t(language, "verifying")
              : t(language, "verifyButton")}
          </button>
        </form>

        <div className="flex items-center justify-between border-t border-[#EDE6D6] pt-3 text-xs">
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || resending}
            className="font-semibold text-neutral-900 underline underline-offset-2 disabled:cursor-not-allowed disabled:text-neutral-400 disabled:no-underline"
          >
            {cooldown > 0
              ? `${t(language, "resendCode")} (${cooldown}s)`
              : t(language, "resendCode")}
          </button>

          <button
            type="button"
            onClick={signOut}
            className="text-neutral-500 hover:text-neutral-900"
          >
            {t(language, "signOut")}
          </button>
        </div>
      </div>
    </AuthCard>
  );
}
