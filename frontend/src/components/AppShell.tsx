"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { LANGUAGE_LABELS, t } from "@/lib/i18n";
import { LanguageCode, UserRole } from "@/lib/types";

interface NavItem {
  href: string;
  labelKey: string;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    labelKey: "navDashboard",
    roles: ["farmer", "aggregator", "lab"],
  },
  { href: "/apiaries", labelKey: "navApiaries", roles: ["farmer"] },
  { href: "/batches", labelKey: "navBatches", roles: ["farmer"] },
  { href: "/handover", labelKey: "navHandover", roles: ["farmer"] },
  { href: "/transfers", labelKey: "navTransfers", roles: ["aggregator"] },
  { href: "/lab", labelKey: "navLab", roles: ["lab"] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, language, setLanguage, signOut } = useAuth();

  const visibleNav = user
    ? NAV_ITEMS.filter((item) => item.roles.includes(user.role))
    : [];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[#EDE6D6] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Left: Brand */}
          <Link
            href={user ? "/dashboard" : "/verify"}
            className="flex items-center gap-2"
          >
            <span className="text-xl" aria-hidden="true">
              🍯
            </span>
            <span className="text-base font-semibold tracking-tight text-neutral-900">
              HoneyChain
            </span>
          </Link>

          {/* Center: Role-filtered Navigation */}
          {visibleNav.length > 0 && (
            <nav className="order-3 flex w-full flex-wrap items-center gap-1 border-t border-[#EDE6D6] pt-2 sm:order-2 sm:w-auto sm:border-t-0 sm:pt-0">
              {visibleNav.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? "bg-neutral-900 text-white"
                        : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                    }`}
                  >
                    {t(language, item.labelKey)}
                  </Link>
                );
              })}
            </nav>
          )}

          {/* Right: Language Select + Sign Out */}
          <div className="order-2 flex items-center gap-2 sm:order-3">
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="rounded-lg border border-[#EDE6D6] bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-800 focus:outline-none"
            >
              {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>

            {user && (
              <button
                type="button"
                onClick={signOut}
                className="rounded-lg border border-[#EDE6D6] bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 transition hover:bg-neutral-50"
              >
                {t(language, "signOut")}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
