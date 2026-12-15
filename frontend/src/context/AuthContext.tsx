"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { LanguageCode, PublicUserProfile } from "@/lib/types";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

interface ToastMessage {
  id: number;
  type: "success" | "error";
  text: string;
}

interface AuthContextValue {
  user: PublicUserProfile | null;
  loading: boolean;
  demoOtp: string | null;
  otpExpiresAt: number | null;
  cooldownRemaining: number;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  refreshUser: () => Promise<PublicUserProfile | null>;
  setAuthState: (payload: {
    user: PublicUserProfile | null;
    demoOtp?: string | null;
    otpExpiresAt?: number | null;
    cooldownRemaining?: number;
  }) => void;
  signOut: () => Promise<void>;
  showToast: (text: string, type?: "success" | "error") => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);
  const [language, setLanguageState] = useState<LanguageCode>("en");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (text: string, type: "success" | "error" = "success") => {
      const id = Date.now();
      setToast({ id, type, text });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4000);
    },
    []
  );

  const refreshUser = useCallback(async (): Promise<PublicUserProfile | null> => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as {
        user?: PublicUserProfile | null;
        demoOtp?: string;
        otpExpiresAt?: number;
        cooldownRemaining?: number;
      };
      const u = data.user ?? null;
      setUser(u);
      setDemoOtp(data.demoOtp ?? null);
      setOtpExpiresAt(data.otpExpiresAt ?? null);
      setCooldownRemaining(data.cooldownRemaining ?? 0);
      if (u?.language) {
        setLanguageState(u.language);
      } else if (typeof window !== "undefined") {
        const saved = localStorage.getItem("hc_lang") as LanguageCode | null;
        if (saved === "en" || saved === "hi" || saved === "te") {
          setLanguageState(saved);
        }
      }
      return u;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setAuthState = useCallback(
    (payload: {
      user: PublicUserProfile | null;
      demoOtp?: string | null;
      otpExpiresAt?: number | null;
      cooldownRemaining?: number;
    }) => {
      setUser(payload.user);
      if (payload.demoOtp !== undefined) setDemoOtp(payload.demoOtp);
      if (payload.otpExpiresAt !== undefined)
        setOtpExpiresAt(payload.otpExpiresAt);
      if (payload.cooldownRemaining !== undefined)
        setCooldownRemaining(payload.cooldownRemaining);
      if (payload.user?.language) setLanguageState(payload.user.language);
    },
    []
  );

  const setLanguage = useCallback(
    async (lang: LanguageCode) => {
      setLanguageState(lang);
      if (typeof window !== "undefined") {
        localStorage.setItem("hc_lang", lang);
      }
      if (user) {
        await fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language: lang }),
        }).catch(() => null);
      }
    },
    [user]
  );

  const signOut = useCallback(async () => {
    await fetch("/api/auth/me", { method: "DELETE" });
    setUser(null);
    setDemoOtp(null);
    setOtpExpiresAt(null);
    showToast("Signed out successfully");
    router.push("/login");
  }, [router, showToast]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        demoOtp,
        otpExpiresAt,
        cooldownRemaining,
        language,
        setLanguage,
        refreshUser,
        setAuthState,
        signOut,
        showToast,
      }}
    >
      {children}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-[#EDE6D6] bg-white px-4 py-3 shadow-lg">
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          )}
          <span className="text-sm font-medium text-neutral-900">
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 text-neutral-400 hover:text-neutral-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
