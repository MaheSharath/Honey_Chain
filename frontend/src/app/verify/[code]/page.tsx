"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeCanvas } from "qrcode.react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { t } from "@/lib/i18n";
import { VerdictConfig } from "@/lib/types";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Flag,
  Share2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface PublicVerifyPayload {
  chainIntact: boolean;
  latestHash: string;
  batch: {
    code: string;
    honeyType: string;
    floralSource: string;
    quantityKg: number;
    productionDate: string;
    apiaryCode: string;
    verificationStatus: string;
    updatedAt: string;
  };
  producer: {
    displayName: string;
  };
  origin: {
    name: string;
    code: string;
    village: string;
    district: string;
    state: string;
    pincode: string;
    numHives: number;
    floralSource: string;
  } | null;
  timeline: Array<{
    id: string;
    eventType: string;
    actorRole: string;
    place: string;
    details: string;
    timestamp: string;
    truncatedHash: string;
    hash: string;
    intact: boolean;
  }>;
  labResult: {
    labName: string;
    verdict: "Verified pure" | "Failed" | "Inconclusive";
    moisturePct: number;
    ph: number;
    hmfMgKg: number;
    diastaseNumber: number;
    electricalConductivity: number;
    sugarPct: number;
    purityStatus: string;
    adulterationType?: string;
    failedThresholds: string[];
    timestamp: string;
  } | null;
  verdictConfig: VerdictConfig;
}

export default function PublicVerifyBatchPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const { showToast, language } = useAuth();

  const [data, setData] = useState<PublicVerifyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Report a problem modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Suspected adulteration");
  const [reportDetails, setReportDetails] = useState("");
  const [reporting, setReporting] = useState(false);

  const loadVerification = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const res = await fetch(
        `/api/public/verify/${encodeURIComponent(code)}`,
        { cache: "no-store" }
      );
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const json = (await res.json()) as PublicVerifyPayload & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Verification failed");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify batch");
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    loadVerification();
  }, [loadVerification]);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    await navigator.clipboard?.writeText(url).catch(() => null);
    showToast("Verification link copied");
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setReporting(true);
    try {
      const res = await fetch("/api/public/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchCode: data.batch.code,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      if (!res.ok) throw new Error("Failed to submit report");
      showToast("Problem report recorded");
      setReportDetails("");
      setReportOpen(false);
    } catch {
      showToast("Could not submit report", "error");
    } finally {
      setReporting(false);
    }
  };

  const renderVerdictBanner = (payload: PublicVerifyPayload) => {
    if (!payload.chainIntact) {
      return {
        wrapper: "border-red-200 bg-red-50 text-red-900",
        title: t(language, "verdictChainFailed"),
        icon: <ShieldAlert className="h-6 w-6 text-red-600" />,
      };
    }
    if (payload.labResult?.verdict === "Verified pure") {
      return {
        wrapper: "border-emerald-200 bg-emerald-50 text-emerald-900",
        title: t(language, "verdictPure"),
        icon: <ShieldCheck className="h-6 w-6 text-emerald-600" />,
      };
    }
    if (payload.labResult?.verdict === "Failed") {
      return {
        wrapper: "border-red-200 bg-red-50 text-red-900",
        title: t(language, "verdictAdulterated"),
        icon: <ShieldAlert className="h-6 w-6 text-red-600" />,
      };
    }
    return {
      wrapper: "border-amber-200 bg-amber-50 text-amber-900",
      title: t(language, "verdictPending"),
      icon: <AlertTriangle className="h-6 w-6 text-amber-600" />,
    };
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link
            href="/verify"
            className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-neutral-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t(language, "verifyAnother")}
          </Link>
          <span className="text-xs text-neutral-500">
            {t(language, "auditTrailChip")}
          </span>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white"
              />
            ))}
          </div>
        ) : notFound ? (
          <div className="rounded-2xl border border-[#EDE6D6] bg-white p-8 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <h1 className="text-xl font-semibold text-neutral-900">
              Batch not found
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              No honey batch matches{" "}
              <span className="font-mono font-semibold">{code}</span>. Check the
              label format <span className="font-mono">HC-YYYY-XXXXXXXX</span>{" "}
              and try again.
            </p>
            <Link
              href="/verify"
              className="mt-5 inline-flex rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Back to Verify
            </Link>
          </div>
        ) : error || !data ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error || "Unable to verify batch"}
          </div>
        ) : (
          (() => {
            const banner = renderVerdictBanner(data);
            const verifyUrl =
              typeof window !== "undefined"
                ? window.location.href
                : `/verify/${data.batch.code}`;
            const cfg = data.verdictConfig;

            const labRows = data.labResult
              ? [
                  {
                    param: "Moisture %",
                    value: `${data.labResult.moisturePct}%`,
                    limit: `≤ ${cfg.maxMoisturePct}%`,
                    pass: data.labResult.moisturePct <= cfg.maxMoisturePct,
                  },
                  {
                    param: "HMF",
                    value: `${data.labResult.hmfMgKg} mg/kg`,
                    limit: `≤ ${cfg.maxHmfMgKg} mg/kg`,
                    pass: data.labResult.hmfMgKg <= cfg.maxHmfMgKg,
                  },
                  {
                    param: "Diastase Number",
                    value: `${data.labResult.diastaseNumber}`,
                    limit: `≥ ${cfg.minDiastaseNumber}`,
                    pass: data.labResult.diastaseNumber >= cfg.minDiastaseNumber,
                  },
                  {
                    param: "Added Sugar %",
                    value: `${data.labResult.sugarPct}%`,
                    limit: `≤ ${cfg.maxSugarPct}%`,
                    pass: data.labResult.sugarPct <= cfg.maxSugarPct,
                  },
                  {
                    param: "pH",
                    value: `${data.labResult.ph}`,
                    limit: "0–14",
                    pass: data.labResult.ph >= 0 && data.labResult.ph <= 14,
                  },
                  {
                    param: "Electrical Conductivity",
                    value: `${data.labResult.electricalConductivity} mS/cm`,
                    limit: "Recorded",
                    pass: true,
                  },
                ]
              : [];

            return (
              <>
                {/* 1. Verdict Banner */}
                <div
                  className={`rounded-2xl border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ${banner.wrapper}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {banner.icon}
                      <div>
                        <h1 className="text-xl font-semibold">{banner.title}</h1>
                        <p className="mt-0.5 text-xs opacity-80">
                          {t(language, "lastUpdated")}:{" "}
                          {new Date(data.batch.updatedAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        data.chainIntact
                          ? "border-emerald-300 bg-white/80 text-emerald-900"
                          : "border-red-300 bg-white/80 text-red-900"
                      }`}
                    >
                      {data.chainIntact
                        ? t(language, "chainIntactChip")
                        : t(language, "chainBrokenChip")}
                    </span>
                  </div>
                </div>

                {/* 2. Batch Facts */}
                <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                  <h2 className="text-[15px] font-semibold text-neutral-900">
                    {t(language, "batchFacts")}
                  </h2>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        {t(language, "codeLabel")}
                      </dt>
                      <dd className="mt-0.5 font-mono font-semibold text-neutral-900">
                        {data.batch.code}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        {t(language, "honeyTypeLabel")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-neutral-900">
                        {data.batch.honeyType}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        {t(language, "productionDateLabel")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-neutral-900">
                        {data.batch.productionDate}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        {t(language, "quantityLabel")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-neutral-900">
                        {data.batch.quantityKg} kg
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        {t(language, "floralSourceLabel")}
                      </dt>
                      <dd className="mt-0.5 font-medium text-neutral-900">
                        {data.batch.floralSource}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        {t(language, "apiaryCodeLabel")}
                      </dt>
                      <dd className="mt-0.5 font-mono font-medium text-neutral-900">
                        {data.batch.apiaryCode}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* 3. Producer */}
                <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                  <h2 className="text-[15px] font-semibold text-neutral-900">
                    {t(language, "producerTitle")}
                  </h2>
                  <p className="mt-2 text-sm font-semibold text-neutral-900">
                    {data.producer.displayName}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {t(language, "producerPrivacyNote")}
                  </p>
                </div>

                {/* 4. Origin */}
                {data.origin && (
                  <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                    <h2 className="text-[15px] font-semibold text-neutral-900">
                      {t(language, "originTitle")}
                    </h2>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-neutral-500">
                          Apiary Name
                        </dt>
                        <dd className="mt-0.5 font-medium">{data.origin.name}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-neutral-500">
                          Village &amp; District
                        </dt>
                        <dd className="mt-0.5 font-medium">
                          {data.origin.village}, {data.origin.district}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-neutral-500">
                          State &amp; Pincode
                        </dt>
                        <dd className="mt-0.5 font-medium">
                          {data.origin.state} — {data.origin.pincode}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-neutral-500">
                          Hives
                        </dt>
                        <dd className="mt-0.5 font-medium">
                          {data.origin.numHives}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-neutral-500">
                          Floral Source
                        </dt>
                        <dd className="mt-0.5 font-medium">
                          {data.origin.floralSource}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}

                {/* 5. Journey Timeline */}
                <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                  <h2 className="text-[15px] font-semibold text-neutral-900">
                    {t(language, "journeyTimeline")}
                  </h2>
                  <ol className="mt-4 space-y-4 border-l-2 border-[#EDE6D6] pl-4">
                    {data.timeline.map((ev) => (
                      <li key={ev.id} className="relative">
                        <span
                          className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${
                            ev.intact ? "bg-neutral-900" : "bg-red-600"
                          }`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-neutral-900">
                            {ev.eventType}
                          </span>
                          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium uppercase text-neutral-700">
                            {ev.actorRole}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-neutral-700">
                          {ev.place} &middot;{" "}
                          {new Date(ev.timestamp).toLocaleString()}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-600">
                          {ev.details}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-neutral-500">
                          SHA-256: {ev.truncatedHash}{" "}
                          {!ev.intact && (
                            <span className="font-semibold text-red-600">
                              (Hash mismatch)
                            </span>
                          )}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* 6. Lab Results Table */}
                <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold text-neutral-900">
                      {t(language, "labResultsTitle")}
                    </h2>
                    {data.labResult && (
                      <span className="text-xs text-neutral-500">
                        {data.labResult.labName}
                      </span>
                    )}
                  </div>

                  {!data.labResult ? (
                    <p className="mt-3 text-sm text-neutral-600">
                      No laboratory test submitted for this batch yet.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#EDE6D6] text-xs uppercase tracking-wide text-neutral-500">
                            <th className="py-2 pr-3">Parameter</th>
                            <th className="py-2 pr-3">Value</th>
                            <th className="py-2 pr-3">Limit</th>
                            <th className="py-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDE6D6]">
                          {labRows.map((row) => (
                            <tr key={row.param}>
                              <td className="py-2.5 pr-3 font-medium text-neutral-900">
                                {row.param}
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-xs text-neutral-800">
                                {row.value}
                              </td>
                              <td className="py-2.5 pr-3 text-xs text-neutral-500">
                                {row.limit}
                              </td>
                              <td className="py-2.5 text-right">
                                {row.pass ? (
                                  <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-600" />
                                ) : (
                                  <XCircle className="ml-auto h-4 w-4 text-red-600" />
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 7. Actions + Printable Certificate Summary */}
                <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                  <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
                    <div className="flex items-center gap-4">
                      <div className="rounded-xl border border-[#EDE6D6] bg-[#FDF6E3]/50 p-2">
                        <QRCodeCanvas value={verifyUrl} size={84} level="M" />
                      </div>
                      <div className="text-xs text-neutral-600">
                        <p className="font-semibold text-neutral-900">
                          Tamper-Evident Certificate
                        </p>
                        <p className="mt-0.5 font-mono">
                          Chain Head: {data.latestHash.slice(0, 16)}...
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t(language, "downloadPdf")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#EDE6D6] bg-white px-3.5 py-2 text-xs font-semibold text-neutral-900 hover:bg-neutral-50"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        {t(language, "reportProblem")}
                      </button>
                      <button
                        type="button"
                        onClick={handleShare}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#EDE6D6] bg-white px-3.5 py-2 text-xs font-semibold text-neutral-900 hover:bg-neutral-50"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        {t(language, "shareBtn")}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            );
          })()
        )}
      </div>

      {reportOpen && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-sm rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-xl space-y-3"
          >
            <h3 className="text-[15px] font-semibold text-neutral-900">
              Report a problem ({data.batch.code})
            </h3>
            <div>
              <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                Reason
              </label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm"
              >
                <option value="Suspected adulteration">
                  Suspected adulteration
                </option>
                <option value="Damaged seal">Damaged seal</option>
                <option value="Label mismatch">Label mismatch</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                Details
              </label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe what you observed..."
                className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-lg border border-[#EDE6D6] bg-white px-4 py-2 text-xs font-semibold text-neutral-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reporting}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white"
              >
                {reporting ? "Submitting..." : "Submit report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
