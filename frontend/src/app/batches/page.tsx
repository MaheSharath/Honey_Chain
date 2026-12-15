"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { RouteGuard } from "@/components/RouteGuard";
import { useAuth } from "@/context/AuthContext";
import { ApiaryRecord, BatchRecord, HoneyType } from "@/lib/types";
import { ArrowRight, Copy, Plus } from "lucide-react";

const HONEY_TYPES: HoneyType[] = [
  "Wild",
  "Mustard",
  "Multiflora",
  "Acacia",
  "Jamun",
];

export default function BatchesPage() {
  const { showToast } = useAuth();
  const [apiaries, setApiaries] = useState<ApiaryRecord[]>([]);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [apiaryId, setApiaryId] = useState("");
  const [honeyType, setHoneyType] = useState<HoneyType>("Wild");
  const [floralSource, setFloralSource] = useState("");
  const [quantityKg, setQuantityKg] = useState("12");
  const [productionDate, setProductionDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [aprRes, batRes] = await Promise.all([
        fetch("/api/apiaries", { cache: "no-store" }),
        fetch("/api/batches", { cache: "no-store" }),
      ]);
      const aprData = (await aprRes.json()) as {
        apiaries?: ApiaryRecord[];
        error?: string;
      };
      const batData = (await batRes.json()) as {
        batches?: BatchRecord[];
        error?: string;
      };
      if (!aprRes.ok) throw new Error(aprData.error || "Failed to load apiaries");
      if (!batRes.ok) throw new Error(batData.error || "Failed to load batches");

      const loadedApr = aprData.apiaries ?? [];
      setApiaries(loadedApr);
      setBatches(batData.batches ?? []);
      if (loadedApr.length > 0) {
        setApiaryId((prev) => prev || loadedApr[0].id);
        setFloralSource((prev) => prev || loadedApr[0].floralSource);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load batches"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!apiaryId) errs.apiaryId = "Select an apiary";
    if (floralSource.trim().length < 2)
      errs.floralSource = "Floral source is required";
    const qty = Number(quantityKg);
    if (!Number.isFinite(qty) || qty < 0.1 || qty > 5000)
      errs.quantityKg = "Quantity must be 0.1 to 5000 kg";
    const today = new Date().toISOString().slice(0, 10);
    if (!productionDate) errs.productionDate = "Production date is required";
    else if (productionDate > today)
      errs.productionDate = "Production date cannot be in the future";

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiaryId,
          honeyType,
          floralSource: floralSource.trim(),
          quantityKg: qty,
          productionDate,
          notes: notes.trim(),
        }),
      });
      const data = (await res.json()) as {
        batch?: BatchRecord;
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok || !data.batch) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        showToast(data.error || "Could not create batch", "error");
        return;
      }

      showToast(`Batch ${data.batch.code} created`);
      setNotes("");
      setShowForm(false);
      await loadData();
    } catch {
      showToast("Network error creating batch", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const copyCode = async (code: string) => {
    await navigator.clipboard?.writeText(code).catch(() => null);
    showToast(`Copied ${code}`);
  };

  const statusChipClass = (status: BatchRecord["verificationStatus"]) => {
    if (status === "Verified") {
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    }
    if (status === "Failed") {
      return "border-red-200 bg-red-50 text-red-800";
    }
    return "border-amber-200 bg-amber-50 text-amber-800";
  };

  return (
    <RouteGuard allowedRoles={["farmer"]}>
      <AppShell>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                Honey Batches
              </h1>
              <p className="mt-1 text-sm text-neutral-600">
                Create traceable honey batches and monitor their custody &amp; lab status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Create batch
            </button>
          </div>

          {showForm && (
            <form
              onSubmit={handleCreate}
              className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
            >
              <h2 className="border-b border-[#EDE6D6] pb-3 text-[15px] font-semibold text-neutral-900">
                Create batch
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Apiary
                  </label>
                  <select
                    value={apiaryId}
                    onChange={(e) => {
                      setApiaryId(e.target.value);
                      const found = apiaries.find((a) => a.id === e.target.value);
                      if (found) setFloralSource(found.floralSource);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  >
                    {apiaries.length === 0 ? (
                      <option value="">No apiaries registered</option>
                    ) : (
                      apiaries.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.code})
                        </option>
                      ))
                    )}
                  </select>
                  {fieldErrors.apiaryId && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.apiaryId}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Honey Type
                  </label>
                  <select
                    value={honeyType}
                    onChange={(e) => setHoneyType(e.target.value as HoneyType)}
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  >
                    {HONEY_TYPES.map((ht) => (
                      <option key={ht} value={ht}>
                        {ht}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Floral Source
                  </label>
                  <input
                    type="text"
                    value={floralSource}
                    onChange={(e) => setFloralSource(e.target.value)}
                    placeholder="Mustard"
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  />
                  {fieldErrors.floralSource && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.floralSource}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Quantity (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="5000"
                    value={quantityKg}
                    onChange={(e) => setQuantityKg(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  />
                  {fieldErrors.quantityKg && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.quantityKg}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Production Date
                  </label>
                  <input
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={productionDate}
                    onChange={(e) => setProductionDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  />
                  {fieldErrors.productionDate && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.productionDate}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Cold-filtered raw harvest"
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-[#EDE6D6] bg-white px-4 py-2 text-sm font-semibold text-neutral-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || apiaries.length === 0}
                  className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create batch"}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {loadError}
            </div>
          ) : batches.length === 0 ? (
            <div className="rounded-2xl border border-[#EDE6D6] bg-white p-8 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <p className="text-[15px] font-semibold text-neutral-900">
                No honey batches yet
              </p>
              <p className="mt-1 text-sm text-neutral-600">
                {apiaries.length === 0
                  ? "Register an apiary first, then create your first honey batch."
                  : 'Click "Create batch" above to log your first harvest.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {batches.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[15px] font-semibold text-neutral-900">
                        {b.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusChipClass(
                          b.verificationStatus
                        )}`}
                      >
                        {b.verificationStatus}
                      </span>
                    </div>
                    <p className="text-sm text-neutral-700">
                      {b.honeyType} &middot; {b.floralSource} &middot;{" "}
                      <strong>{b.quantityKg} kg</strong> &middot;{" "}
                      {b.productionDate}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Current holder: <strong>{b.currentHolderName}</strong> (
                      {b.currentHolderRole})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyCode(b.code)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#EDE6D6] bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy code
                    </button>
                    {b.currentHolderRole === "farmer" && (
                      <Link
                        href={`/handover?batchId=${encodeURIComponent(b.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
                      >
                        Hand over
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </AppShell>
    </RouteGuard>
  );
}
