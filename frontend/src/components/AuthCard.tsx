"use client";

import React from "react";

export function AuthCard({
  subtitle,
  children,
}: {
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-[#EDE6D6] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.04)]">
        <div className="mb-5 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF6E3] text-2xl border border-[#EDE6D6]">
            🍯
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
            HoneyChain
          </h1>
          <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
