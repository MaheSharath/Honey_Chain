"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { useAuth } from "@/context/AuthContext";
import { t } from "@/lib/i18n";
import { PublicUserProfile, UserRole } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, language, setAuthState, showToast } = useAuth();

  const [role, setRole] = useState<UserRole>("farmer");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace(user.verified ? "/dashboard" : "/verify-otp");
    }
  }, [loading, router, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const errors: Record<string, string> = {};
    if (role === "farmer" || role === "aggregator") {
      const digits = phone.replace(/\D/g, "");
      if (!/^[6-9]\d{9}$/.test(digits)) {
        errors.phone = "Enter a valid 10-digit Indian phone number";
      }
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = "Enter a valid email address";
      }
    }
    if (!password) {
      errors.password = "Password is required";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, phone, email, password }),
      });
      const data = (await res.json()) as {
        user?: PublicUserProfile;
        demoOtp?: string;
        otpExpiresAt?: number;
        error?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!res.ok || !data.user) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setFormError(data.error || "Sign in failed");
        return;
      }

      setAuthState({
        user: data.user,
        demoOtp: data.demoOtp ?? null,
        otpExpiresAt: data.otpExpiresAt ?? null,
      });

      if (!data.user.verified) {
        router.push("/verify-otp");
      } else {
        showToast(`Welcome back, ${data.user.fullName}`);
        router.push("/dashboard");
      }
    } catch {
      setFormError("Unable to reach authentication service");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard subtitle={t(language, "authSubtitle")}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <RoleSwitcher
          value={role}
          onChange={(r) => {
            setRole(r);
            setFieldErrors({});
            setFormError(null);
          }}
        />

        {role === "farmer" || role === "aggregator" ? (
          <div>
            <label
              htmlFor="login-phone"
              className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
            >
              {t(language, "phoneLabel")}
            </label>
            <div className="mt-1 flex overflow-hidden rounded-lg border border-[#EDE6D6] bg-white focus-within:border-neutral-900">
              <span className="flex items-center border-r border-[#EDE6D6] bg-neutral-50 px-3 text-sm font-medium text-neutral-600">
                +91
              </span>
              <input
                id="login-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="9876543210"
                className="w-full px-3 py-2 text-sm text-neutral-900 focus:outline-none"
              />
            </div>
            {fieldErrors.phone && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
            )}
          </div>
        ) : (
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
            >
              {t(language, "emailLabel")}
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="inspector@purilab.in"
              className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
            )}
          </div>
        )}

        <div>
          <label
            htmlFor="login-password"
            className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
          >
            {t(language, "passwordLabel")}
          </label>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
          />
          {fieldErrors.password && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
          )}
        </div>

        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            {formError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
        >
          {submitting ? t(language, "signingIn") : t(language, "signIn")}
        </button>

        <div className="rounded-xl border border-[#EDE6D6] bg-[#FDF6E3]/60 p-3 text-xs">
          <p className="font-semibold text-neutral-800">
            Demo Seeded Accounts (Password: <span className="font-mono">Password123!</span>)
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setRole("farmer");
                setPhone("9876543210");
                setPassword("Password123!");
              }}
              className="rounded-md border border-[#EDE6D6] bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50"
            >
              Farmer Ramesh
            </button>
            <button
              type="button"
              onClick={() => {
                setRole("aggregator");
                setPhone("9876543211");
                setPassword("Password123!");
              }}
              className="rounded-md border border-[#EDE6D6] bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50"
            >
              Aggregator Suresh
            </button>
            <button
              type="button"
              onClick={() => {
                setRole("lab");
                setEmail("lab@purilab.in");
                setPassword("Password123!");
              }}
              className="rounded-md border border-[#EDE6D6] bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50"
            >
              Puri Lab
            </button>
          </div>
        </div>

        <div className="space-y-2 border-t border-[#EDE6D6] pt-4 text-center text-xs">
          <p className="text-neutral-600">
            {t(language, "noAccount")}{" "}
            <Link
              href="/register"
              className="font-semibold text-neutral-900 underline underline-offset-2"
            >
              {t(language, "register")}
            </Link>
          </p>
          <p>
            <Link
              href="/verify"
              className="font-semibold text-amber-800 hover:underline"
            >
              {t(language, "consumerPrompt")}
            </Link>
          </p>
        </div>
      </form>
    </AuthCard>
  );
}
