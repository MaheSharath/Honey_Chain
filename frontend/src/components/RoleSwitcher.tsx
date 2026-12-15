"use client";

import React from "react";
import { UserRole } from "@/lib/types";
import { t } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";

const ROLES: { key: UserRole; labelKey: string }[] = [
  { key: "farmer", labelKey: "farmer" },
  { key: "aggregator", labelKey: "aggregator" },
  { key: "lab", labelKey: "lab" },
];

export function RoleSwitcher({
  value,
  onChange,
}: {
  value: UserRole;
  onChange: (role: UserRole) => void;
}) {
  const { language } = useAuth();

  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1">
      {ROLES.map((r) => {
        const active = value === r.key;
        return (
          <button
            key={r.key}
            type="button"
            onClick={() => onChange(r.key)}
            className={`rounded-lg py-1.5 text-center text-xs font-semibold transition ${
              active
                ? "bg-white text-neutral-900 shadow-sm"
                : "text-neutral-600 hover:text-neutral-900"
            }`}
          >
            {t(language, r.labelKey)}
          </button>
        );
      })}
    </div>
  );
}
