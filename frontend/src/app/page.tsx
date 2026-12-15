"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function HomeRedirectPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (!user.verified) {
      router.replace("/verify-otp");
    } else {
      router.replace("/dashboard");
    }
  }, [loading, router, user]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="rounded-2xl border border-[#EDE6D6] bg-white px-6 py-4 text-sm text-neutral-600 shadow-sm">
        Loading HoneyChain...
      </div>
    </div>
  );
}
