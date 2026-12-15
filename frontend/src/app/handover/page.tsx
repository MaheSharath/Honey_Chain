"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import { AppShell } from "@/components/AppShell";
import { RouteGuard } from "@/components/RouteGuard";
import { useAuth } from "@/context/AuthContext";
import { BatchRecord, HandoverTokenRecord } from "@/lib/types";
import { Copy, Download, QrCode, Share2 } from "lucide-react";

function HandoverContent() {
  const searchParams = useSearchParams();
  const initialBatchId = searchParams.get("batchId") || "";
  const { showToast } = useAuth();

  const [heldBatches, setHeldBatches] = useState<BatchRecord[]>([]);
  const [tokens, setTokens] = useState<HandoverTokenRecord[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId);
  const [activeToken, setActiveToken] = useState<HandoverTokenRecord | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [countdownText, setCountdownText] = useState("");

  const loadHandovers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/handover", { cache: "no-store" });
      const data = (await res.json()) as {
        heldBatches?: BatchRecord[];
        tokens?: HandoverTokenRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load handovers");

      const batches = data.heldBatches ?? [];
      const tokList = data.tokens ?? [];
      setHeldBatches(batches);
      setTokens(tokList);

      const targetBatchId =
        initialBatchId && batches.some((b) => b.id === initialBatchId)
          ? initialBatchId
          : batches[0]?.id || "";
      setSelectedBatchId((prev) => prev || targetBatchId);

      const pendingForTarget = tokList.find(
        (t) =>
          t.batchId === (targetBatchId || batches[0]?.id) &&
          t.status === "Pending" &&
          t.expiresAt > Date.now()
      );
      if (pendingForTarget) {
        setActiveToken(pendingForTarget);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load handovers"
      );
    } finally {
      setLoading(false);
    }
  }, [initialBatchId]);

  useEffect(() => {
    loadHandovers();
  }, [loadHandovers]);

  useEffect(() => {
    if (!activeToken) {
      setCountdownText("");
      return;
    }
    const update = () => {
      const diff = Math.max(0, activeToken.expiresAt - Date.now());
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setCountdownText(
        `${String(hrs).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`
      );
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [activeToken]);

  const handleGenerateQr = async () => {
    if (!selectedBatchId) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: selectedBatchId }),
      });
      const data = (await res.json()) as {
        tokenRecord?: HandoverTokenRecord;
        error?: string;
      };
      if (!res.ok || !data.tokenRecord) {
        showToast(data.error || "Could not generate QR token", "error");
        return;
      }
      setActiveToken(data.tokenRecord);
      showToast(
        `Generated single-use handover token for ${data.tokenRecord.batchCode}`
      );
      await loadHandovers();
    } catch {
      showToast("Network error generating token", "error");
    } finally {
      setGenerating(false);
    }
  };

  const shortLink =
    activeToken && typeof window !== "undefined"
      ? `${window.location.origin}/t/${activeToken.token}`
      : activeToken
        ? `/t/${activeToken.token}`
        : "";

  const whatsappUrl = activeToken
    ? `https://wa.me/?text=${encodeURIComponent(
        `HoneyChain Handover for ${activeToken.batchCode}\nToken: ${activeToken.token}\nAccept transfer: ${shortLink}`
      )}`
    : "#";

  const handleDownloadQrPng = () => {
    const canvas = document.getElementById(
      "handover-qr-canvas"
    ) as HTMLCanvasElement | null;
    if (!canvas || !activeToken) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${activeToken.batchCode}-handover-qr.png`;
    link.click();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          Batch Handover
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Generate a single-use 32-hex QR custody token for an Aggregator.
          Regenerating invalidates any previous pending token.
        </p>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white" />
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : heldBatches.length === 0 ? (
        <div className="rounded-2xl border border-[#EDE6D6] bg-white p-8 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <p className="text-[15px] font-semibold text-neutral-900">
            No batches currently held
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            Create a honey batch first before generating a handover QR.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-4">
            <h2 className="text-[15px] font-semibold text-neutral-900">
              Select Batch to Hand Over
            </h2>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                Held Batch
              </label>
              <select
                value={selectedBatchId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedBatchId(id);
                  const existing = tokens.find(
                    (t) =>
                      t.batchId === id &&
                      t.status === "Pending" &&
                      t.expiresAt > Date.now()
                  );
                  setActiveToken(existing ?? null);
                }}
                className="mt-1 w-full rounded-lg border border-[#EDE6D6] bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              >
                {heldBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.honeyType} ({b.quantityKg} kg)
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateQr}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-neutral-900 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <QrCode className="h-4 w-4" />
              {generating ? "Generating..." : "Generate QR"}
            </button>
          </div>

          {activeToken && (
            <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-neutral-900">
                  {activeToken.batchCode}
                </span>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {activeToken.status}
                </span>
              </div>

              <div className="flex justify-center rounded-xl border border-[#EDE6D6] bg-white p-4">
                <QRCodeCanvas
                  id="handover-qr-canvas"
                  value={activeToken.token}
                  size={280}
                  level="M"
                  marginSize={4}
                  bgColor="#ffffff"
                  fgColor="#000000"
                  style={{ imageRendering: "pixelated" }}
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                  Single-Use 32-Hex Token
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 overflow-x-auto rounded-lg border border-[#EDE6D6] bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-900">
                    {activeToken.token}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard
                        ?.writeText(activeToken.token)
                        .catch(() => null);
                      showToast("Token copied");
                    }}
                    className="rounded-lg border border-[#EDE6D6] bg-white p-2 text-neutral-800 hover:bg-neutral-50"
                    title="Copy token"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#EDE6D6] bg-white py-2 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
                >
                  <Download className="h-4 w-4" />
                  Download QR as PNG
                </button>
                <p className="text-xs text-neutral-500">
                  Expires in:{" "}
                  <span className="font-mono font-semibold text-neutral-800">
                    {countdownText}
                  </span>
                </p>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#EDE6D6] bg-white py-2 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
              >
                <Share2 className="h-4 w-4" />
                Share via WhatsApp
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function HandoverPage() {
  return (
    <RouteGuard allowedRoles={["farmer"]}>
      <AppShell>
        <Suspense
          fallback={
            <div className="h-48 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white" />
          }
        >
          <HandoverContent />
        </Suspense>
      </AppShell>
    </RouteGuard>
  );
}
