"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { RouteGuard } from "@/components/RouteGuard";
import { useAuth } from "@/context/AuthContext";
import { LabTestRecord, PurityStatus } from "@/lib/types";
import { ChevronDown, ChevronUp } from "lucide-react";

interface LabBatchOption {
  id: string;
  code: string;
  honeyType: string;
  floralSource: string;
  quantityKg: number;
  productionDate: string;
  verificationStatus: string;
}

const ADULTERANTS = [
  "Sugar Syrup / C3-C4 Dilution",
  "Jaggery",
  "Rice Syrup",
  "High Moisture / Fermentation",
  "Excessive HMF / Heat Damage",
  "Antibiotic Residue",
  "Foreign Pollen / Origin Mismatch",
  "Water",
  "Other / Pending Further Assay",
];

export default function LabPage() {
  const { showToast } = useAuth();
  const [batches, setBatches] = useState<LabBatchOption[]>([]);
  const [tests, setTests] = useState<LabTestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [batchSearch, setBatchSearch] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [moisturePct, setMoisturePct] = useState("17.4");
  const [ph, setPh] = useState("3.9");
  const [hmfMgKg, setHmfMgKg] = useState("18");
  const [diastaseNumber, setDiastaseNumber] = useState("14");
  const [electricalConductivity, setElectricalConductivity] = useState("0.42");
  const [sugarPct, setSugarPct] = useState("2.1");
  const [purityStatus, setPurityStatus] = useState<PurityStatus>("Pure");
  const [adulterationType, setAdulterationType] = useState("");
  const [notes, setNotes] = useState("");
  const [certificatePhoto, setCertificatePhoto] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<{
    verdict: string;
    failedThresholds: string[];
  } | null>(null);
  const [expandedTestId, setExpandedTestId] = useState<string | null>(null);

  const loadLabData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/lab-tests", { cache: "no-store" });
      const data = (await res.json()) as {
        batches?: LabBatchOption[];
        tests?: LabTestRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load lab queue");
      const list = data.batches ?? [];
      setBatches(list);
      setTests(data.tests ?? []);
      if (list.length > 0) {
        setSelectedBatchId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load lab queue"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLabData();
  }, [loadLabData]);

  const filteredBatchOptions = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        b.honeyType.toLowerCase().includes(q) ||
        b.floralSource.toLowerCase().includes(q)
    );
  }, [batches, batchSearch]);

  const testsForSelectedBatch = useMemo(
    () => tests.filter((t) => t.batchId === selectedBatchId),
    [selectedBatchId, tests]
  );

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCertificatePhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!selectedBatchId) errs.batchId = "Select a batch";

    const m = Number(moisturePct);
    const p = Number(ph);
    const h = Number(hmfMgKg);
    const d = Number(diastaseNumber);
    const ec = Number(electricalConductivity);
    const s = Number(sugarPct);

    if (!Number.isFinite(m) || m < 0 || m > 40)
      errs.moisturePct = "Moisture must be 0 to 40";
    if (!Number.isFinite(p) || p < 0 || p > 14) errs.ph = "pH must be 0 to 14";
    if (!Number.isFinite(h) || h < 0 || h > 500)
      errs.hmfMgKg = "HMF must be 0 to 500";
    if (!Number.isFinite(d) || d < 0)
      errs.diastaseNumber = "Enter a valid diastase number";
    if (!Number.isFinite(ec) || ec < 0)
      errs.electricalConductivity = "Enter a valid conductivity";
    if (!Number.isFinite(s) || s < 0 || s > 100)
      errs.sugarPct = "Sugar must be 0 to 100";

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/lab-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: selectedBatchId,
          moisturePct: m,
          ph: p,
          hmfMgKg: h,
          diastaseNumber: d,
          electricalConductivity: ec,
          sugarPct: s,
          purityStatus,
          adulterationType:
            purityStatus === "Adulterated" || purityStatus === "Inconclusive"
              ? adulterationType
              : "",
          notes,
          certificatePhoto,
        }),
      });
      const data = (await res.json()) as {
        verdict?: string;
        failedThresholds?: string[];
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok || !data.verdict) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        showToast(data.error || "Could not submit lab test", "error");
        return;
      }

      setLastResult({
        verdict: data.verdict,
        failedThresholds: data.failedThresholds ?? [],
      });
      showToast(`Lab test saved: ${data.verdict}`);
      await loadLabData();
    } catch {
      showToast("Network error submitting test", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RouteGuard allowedRoles={["lab"]}>
      <AppShell>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
              Quality Lab Testing
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              Evaluate moisture, HMF, diastase, conductivity, and sugar purity
              against Codex limits.
            </p>
          </div>

          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white" />
          ) : loadError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {loadError}
            </div>
          ) : (
            <>
              <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-4"
              >
                <h2 className="border-b border-[#EDE6D6] pb-3 text-[15px] font-semibold text-neutral-900">
                  New quality test
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                      Search Batch
                    </label>
                    <input
                      type="text"
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      placeholder="Filter by code, type, or flora..."
                      className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                      Select Batch
                    </label>
                    <select
                      value={selectedBatchId}
                      onChange={(e) => {
                        setSelectedBatchId(e.target.value);
                        setLastResult(null);
                      }}
                      className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    >
                      {filteredBatchOptions.length === 0 ? (
                        <option value="">No batches available</option>
                      ) : (
                        filteredBatchOptions.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code} — {b.honeyType} ({b.quantityKg} kg) [
                            {b.verificationStatus}]
                          </option>
                        ))
                      )}
                    </select>
                    {fieldErrors.batchId && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.batchId}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[
                    {
                      key: "moisturePct",
                      label: "Moisture % (≤ 20)",
                      val: moisturePct,
                      set: setMoisturePct,
                      step: "0.1",
                    },
                    {
                      key: "ph",
                      label: "pH (0–14)",
                      val: ph,
                      set: setPh,
                      step: "0.1",
                    },
                    {
                      key: "hmfMgKg",
                      label: "HMF mg/kg (≤ 80)",
                      val: hmfMgKg,
                      set: setHmfMgKg,
                      step: "0.1",
                    },
                    {
                      key: "diastaseNumber",
                      label: "Diastase Number (≥ 8)",
                      val: diastaseNumber,
                      set: setDiastaseNumber,
                      step: "0.1",
                    },
                    {
                      key: "electricalConductivity",
                      label: "Conductivity (mS/cm)",
                      val: electricalConductivity,
                      set: setElectricalConductivity,
                      step: "0.01",
                    },
                    {
                      key: "sugarPct",
                      label: "Added Sugar % (≤ 5)",
                      val: sugarPct,
                      set: setSugarPct,
                      step: "0.1",
                    },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        step={field.step}
                        value={field.val}
                        onChange={(e) => field.set(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                      />
                      {fieldErrors[field.key] && (
                        <p className="mt-1 text-xs text-red-600">
                          {fieldErrors[field.key]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                      Purity Status
                    </label>
                    <select
                      value={purityStatus}
                      onChange={(e) => {
                        const next = e.target.value as PurityStatus;
                        setPurityStatus(next);
                        if (next !== "Adulterated" && next !== "Inconclusive") {
                          setAdulterationType("");
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    >
                      <option value="Pure">Pure / Verified</option>
                      <option value="Adulterated">Adulterated</option>
                      <option value="Inconclusive">Inconclusive</option>
                    </select>
                  </div>

                  {(purityStatus === "Adulterated" ||
                    purityStatus === "Inconclusive") && (
                    <div>
                      <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                        Adulteration Type
                      </label>
                      <select
                        value={adulterationType}
                        onChange={(e) => setAdulterationType(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                      >
                        <option value="">Select adulteration type...</option>
                        {ADULTERANTS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                      Certificate Photo (optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="mt-1 w-full text-xs text-neutral-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Lab Notes
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional inspection observations..."
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                  />
                </div>

                {lastResult && (
                  <div
                    className={`rounded-xl border p-4 text-sm ${
                      lastResult.verdict === "Verified pure"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : lastResult.verdict === "Failed"
                          ? "border-red-200 bg-red-50 text-red-900"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <p className="font-semibold">Verdict: {lastResult.verdict}</p>
                    {lastResult.failedThresholds.length > 0 && (
                      <ul className="mt-1 list-disc pl-5 text-xs">
                        {lastResult.failedThresholds.map((ft) => (
                          <li key={ft}>{ft}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !selectedBatchId}
                    className="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Submit quality test"}
                  </button>
                </div>
              </form>

              {/* Tests for this batch */}
              <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-3">
                <h2 className="text-[15px] font-semibold text-neutral-900">
                  Tests for this batch ({testsForSelectedBatch.length})
                </h2>

                {testsForSelectedBatch.length === 0 ? (
                  <p className="text-sm text-neutral-500">
                    No quality tests recorded yet for this batch.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {testsForSelectedBatch.map((lt) => {
                      const isExpanded = expandedTestId === lt.id;
                      const chip =
                        lt.verdict === "Verified pure"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : lt.verdict === "Failed"
                            ? "border-red-200 bg-red-50 text-red-800"
                            : "border-amber-200 bg-amber-50 text-amber-800";
                      return (
                        <div
                          key={lt.id}
                          className="rounded-xl border border-[#EDE6D6] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-sm font-semibold text-neutral-900">
                                {lt.labName}
                              </span>
                              <p className="text-xs text-neutral-500">
                                {new Date(lt.timestamp).toLocaleString()}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${chip}`}
                              >
                                {lt.verdict}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTestId(isExpanded ? null : lt.id)
                                }
                                className="rounded-lg border border-[#EDE6D6] p-1 text-neutral-600 hover:bg-neutral-50"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#EDE6D6] pt-3 text-xs text-neutral-700 sm:grid-cols-3">
                              <div>Moisture: {lt.moisturePct}%</div>
                              <div>pH: {lt.ph}</div>
                              <div>HMF: {lt.hmfMgKg} mg/kg</div>
                              <div>Diastase: {lt.diastaseNumber}</div>
                              <div>
                                Conductivity: {lt.electricalConductivity} mS/cm
                              </div>
                              <div>Sugar: {lt.sugarPct}%</div>
                              <div>Purity: {lt.purityStatus}</div>
                              {lt.adulterationType && (
                                <div className="col-span-2 text-red-700">
                                  Adulterant: {lt.adulterationType}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </AppShell>
    </RouteGuard>
  );
}
