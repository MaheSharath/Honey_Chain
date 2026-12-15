"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { useAuth } from "@/context/AuthContext";
import { t } from "@/lib/i18n";
import { PublicUserProfile, UserRole } from "@/lib/types";

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading, language, setAuthState, showToast } = useAuth();

  const [role, setRole] = useState<UserRole>("farmer");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [labName, setLabName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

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
    if (fullName.trim().length < 2) {
      errors.fullName = "Full name is required";
    }
    if (role === "farmer" || role === "aggregator") {
      if (username.trim().length < 3) {
        errors.username = "Username must be at least 3 characters";
      }
      const digits = phone.replace(/\D/g, "");
      if (!/^[6-9]\d{9}$/.test(digits)) {
        errors.phone = "Enter a valid 10-digit Indian phone number";
      }
    } else {
      if (labName.trim().length < 2) {
        errors.labName = "Lab name is required";
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = "Enter a valid email address";
      }
    }
    if (password.length < 8) {
      errors.password = "Password must be at least 8 characters";
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = "Passwords do not match";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          fullName,
          username,
          labName,
          phone,
          email,
          password,
          confirmPassword,
        }),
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
        setFormError(data.error || "Registration failed");
        return;
      }

      setAuthState({
        user: data.user,
        demoOtp: data.demoOtp ?? null,
        otpExpiresAt: data.otpExpiresAt ?? null,
        cooldownRemaining: 30,
      });
      showToast("Account created! Verify the 6-digit OTP to continue.");
      router.push("/verify-otp");
    } catch {
      setFormError("Unable to reach registration service");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard subtitle={t(language, "authSubtitle")}>
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <RoleSwitcher
          value={role}
          onChange={(r) => {
            setRole(r);
            setFieldErrors({});
            setFormError(null);
          }}
        />

        <div>
          <label
            htmlFor="reg-fullname"
            className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
          >
            {t(language, "fullNameLabel")}
          </label>
          <input
            id="reg-fullname"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ramesh Naidu"
            className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
          />
          {fieldErrors.fullName && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
          )}
        </div>

        {role === "farmer" || role === "aggregator" ? (
          <>
            <div>
              <label
                htmlFor="reg-username"
                className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
              >
                {t(language, "usernameLabel")}
              </label>
              <input
                id="reg-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ramesh_apiary"
                className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
              {fieldErrors.username && (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
              >
                {t(language, "phoneLabel")}
              </label>
              <div className="mt-1 flex overflow-hidden rounded-lg border border-[#EDE6D6] bg-white focus-within:border-neutral-900">
                <span className="flex items-center border-r border-[#EDE6D6] bg-neutral-50 px-3 text-sm font-medium text-neutral-600">
                  +91
                </span>
                <input
                  id="reg-phone"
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
          </>
        ) : (
          <>
            <div>
              <label
                htmlFor="reg-labname"
                className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
              >
                {t(language, "labNameLabel")}
              </label>
              <input
                id="reg-labname"
                type="text"
                value={labName}
                onChange={(e) => setLabName(e.target.value)}
                placeholder="Puri Lab"
                className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
              {fieldErrors.labName && (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.labName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
              >
                {t(language, "emailLabel")}
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="qc@purilab.in"
                className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
              )}
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="reg-password"
            className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
          >
            {t(language, "passwordLabel")}
          </label>
          <input
            id="reg-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
          />
          {fieldErrors.password && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-confirm"
            className="block text-xs font-medium uppercase tracking-wide text-neutral-500"
          >
            {t(language, "confirmPasswordLabel")}
          </label>
          <input
            id="reg-confirm"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
          />
          {fieldErrors.confirmPassword && (
            <p className="mt-1 text-xs text-red-600">
              {fieldErrors.confirmPassword}
            </p>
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
          {submitting
            ? t(language, "creatingAccount")
            : t(language, "createAccount")}
        </button>

        <div className="border-t border-[#EDE6D6] pt-3 text-center text-xs">
          <p className="text-neutral-600">
            {t(language, "alreadyHaveAccount")}{" "}
            <Link
              href="/login"
              className="font-semibold text-neutral-900 underline underline-offset-2"
            >
              {t(language, "signIn")}
            </Link>
          </p>
        </div>
      </form>
    </AuthCard>
  );
}
