"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { RouteGuard } from "@/components/RouteGuard";
import { useAuth } from "@/context/AuthContext";
import { t } from "@/lib/i18n";

interface StatCard {
  label: string;
  value: number;
  tone: "neutral" | "amber" | "emerald" | "red";
}

export default function DashboardPage() {
  const { user, language } = useAuth();
  const [stats, setStats] = useState<StatCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.verified) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        const data = (await res.json()) as {
          stats?: StatCard[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load dashboard");
        if (!cancelled) setStats(data.stats ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load dashboard"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const roleBadgeLabel = user ? t(language, user.role) : "";

  const quickActions =
    user?.role === "farmer"
      ? [
          {
            href: "/apiaries",
            title: "Manage Apiaries",
            desc: "Register hives and floral origins",
          },
          {
            href: "/batches",
            title: "Create Honey Batch",
            desc: "Log harvest quantity and production date",
          },
          {
            href: "/handover",
            title: "Hand Over Batch",
            desc: "Generate a single-use QR custody token",
          },
        ]
      : user?.role === "aggregator"
        ? [
            {
              href: "/transfers",
              title: "Accept Batch Transfer",
              desc: "Scan QR or enter a 32-hex handover token",
            },
          ]
        : [
            {
              href: "/lab",
              title: "New Quality Test",
              desc: "Submit moisture, HMF, diastase & purity verdict",
            },
          ];

  return (
    <RouteGuard>
      <AppShell>
        <div className="space-y-6">
          {/* Greeting */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                {t(language, "welcomeBack")}, {user?.fullName}
              </h1>
              <p className="mt-1 text-sm text-neutral-600">
                Manage your tamper-evident honey traceability records.
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              {roleBadgeLabel}
            </span>
          </div>

          {/* Stat Cards */}
          {loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {error}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {stats.map((card) => {
                const chipColor =
                  card.tone === "emerald"
                    ? "text-emerald-700"
                    : card.tone === "amber"
                      ? "text-amber-700"
                      : card.tone === "red"
                        ? "text-red-700"
                        : "text-neutral-900";
                return (
                  <div
                    key={card.label}
                    className="rounded-2xl border border-[#EDE6D6] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
                  >
                    <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                      {card.label}
                    </p>
                    <p className={`mt-2 text-2xl font-semibold ${chipColor}`}>
                      {card.value}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Actions */}
          <section className="space-y-3">
            <h2 className="text-[15px] font-semibold text-neutral-900">
              {t(language, "quickActions")}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {quickActions.map((act) => (
                <Link
                  key={act.href}
                  href={act.href}
                  className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition hover:border-neutral-400"
                >
                  <p className="text-[15px] font-semibold text-neutral-900">
                    {act.title}
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">{act.desc}</p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </AppShell>
    </RouteGuard>
  );
}
