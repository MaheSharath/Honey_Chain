"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { RouteGuard } from "@/components/RouteGuard";
import { useAuth } from "@/context/AuthContext";
import {
  decodeQrFromCanvas,
  decodeQrFromImageFile,
  parseHandoverToken,
} from "@/lib/qrHandover";
import { Camera, Flashlight, QrCode, Upload, X } from "lucide-react";

interface TransferItem {
  token: string;
  batchId: string;
  batchCode: string;
  honeyType: string;
  quantityKg: number;
  fromName: string;
  status: "Pending" | "Accepted" | "Expired";
  acceptedAt: string | null;
}

function TransfersContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const { showToast } = useAuth();

  const [tokenInput, setTokenInput] = useState(initialToken);
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [filter, setFilter] = useState<"All" | "Pending" | "Accepted">("All");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  // Camera Scanner Modal State
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<string>("Starting camera…");
  const [modalError, setModalError] = useState<string | null>(null);
  const [manualModalInput, setManualModalInput] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopCameraTracks = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/transfers", { cache: "no-store" });
      const data = (await res.json()) as {
        transfers?: TransferItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load transfers");
      setTransfers(data.transfers ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load transfers"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTransfers();
  }, [loadTransfers]);

  const submitAcceptToken = useCallback(
    async (rawToken: string) => {
      setAcceptError(null);
      const parsed = parseHandoverToken(rawToken);
      if (!parsed) {
        setAcceptError("Invalid transfer token: expected a 32-hex handover code");
        return;
      }

      setAccepting(true);
      try {
        const res = await fetch("/api/transfers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: parsed }),
        });
        const data = (await res.json()) as {
          batch?: { code: string };
          error?: string;
        };
        if (!res.ok || !data.batch) {
          setAcceptError(data.error || "Could not accept transfer");
          return;
        }

        showToast(`Batch ${data.batch.code} accepted`);
        setTokenInput("");
        await loadTransfers();
      } catch {
        setAcceptError("Network error accepting transfer");
      } finally {
        setAccepting(false);
      }
    },
    [loadTransfers, showToast]
  );

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) {
      setAcceptError("Enter a 32-hex handover token");
      return;
    }
    await submitAcceptToken(tokenInput);
  };

  useEffect(() => {
    if (!scannerOpen) {
      stopCameraTracks();
      return;
    }

    let cancelled = false;
    let steadyTimer: ReturnType<typeof setTimeout> | null = null;
    let lastScanAt = 0;

    setScanStatus("Starting camera…");
    setModalError(null);
    setManualModalInput("");

    async function startScanner() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not available in this browser.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];

        if (track) {
          try {
            await track.applyConstraints({
              advanced: [
                { focusMode: "continuous" } as unknown as MediaTrackConstraintSet,
              ],
            });
          } catch {
            // Continuous autofocus not supported on this device
          }

          try {
            const caps = track.getCapabilities?.() as
              | { torch?: boolean }
              | undefined;
            if (caps?.torch) {
              setTorchSupported(true);
            }
          } catch {
            // Ignore capabilities check failure
          }
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        if (cancelled) return;
        setScanStatus("Point your camera at the QR code");

        steadyTimer = setTimeout(() => {
          if (!cancelled) {
            setScanStatus("Hold steady, aim at the code");
          }
        }, 8000);

        if (!offscreenCanvasRef.current) {
          offscreenCanvasRef.current = document.createElement("canvas");
        }
        const canvas = offscreenCanvasRef.current;

        const tick = async (now: number) => {
          if (cancelled) return;
          rafRef.current = requestAnimationFrame(tick);

          // Throttle to ~12 scans/sec (~83ms)
          if (now - lastScanAt < 83) return;
          if (!video || video.readyState < 2 || video.videoWidth === 0) return;
          lastScanAt = now;

          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const shortSide = Math.min(vw, vh);
          const scale = shortSide < 720 && shortSide > 0 ? 720 / shortSide : 1;
          const targetW = Math.round(vw * scale);
          const targetH = Math.round(vh * scale);

          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, targetW, targetH);

          const rawText = await decodeQrFromCanvas(canvas);
          if (!rawText || cancelled) return;

          const parsed = parseHandoverToken(rawText);
          if (!parsed) {
            setModalError("That QR isn't a HoneyChain handover code");
            return;
          }

          // Valid token decoded: stop tracks, close modal, and accept
          cancelled = true;
          stopCameraTracks();
          setScannerOpen(false);
          setTokenInput(parsed);
          await submitAcceptToken(parsed);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setScanStatus("Camera blocked. Use the options below");
        }
      }
    }

    startScanner();
    return () => {
      cancelled = true;
      if (steadyTimer) clearTimeout(steadyTimer);
      stopCameraTracks();
    };
  }, [scannerOpen, stopCameraTracks, submitAcceptToken]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore unsupported torch toggle
    }
  };

  const handleUploadQrImage = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setModalError(null);
    const raw = await decodeQrFromImageFile(file);
    if (!raw) {
      setModalError("That QR isn't a HoneyChain handover code");
      return;
    }

    const parsed = parseHandoverToken(raw);
    if (!parsed) {
      setModalError("That QR isn't a HoneyChain handover code");
      return;
    }

    stopCameraTracks();
    setScannerOpen(false);
    setTokenInput(parsed);
    await submitAcceptToken(parsed);
  };

  const handleManualDone = async () => {
    setModalError(null);
    const parsed = parseHandoverToken(manualModalInput);
    if (!parsed) {
      setModalError("That QR isn't a HoneyChain handover code");
      return;
    }
    stopCameraTracks();
    setScannerOpen(false);
    setTokenInput(parsed);
    await submitAcceptToken(parsed);
  };

  const filteredTransfers = useMemo(() => {
    if (filter === "All") return transfers;
    return transfers.filter((t) => t.status === filter);
  }, [filter, transfers]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          Batch Transfers
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Scan a farmer&apos;s handover QR or paste a 32-hex token to accept
          custody.
        </p>
      </div>

      {/* Accept Batch Card */}
      <div className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <h2 className="text-[15px] font-semibold text-neutral-900">
          Accept batch
        </h2>
        <form onSubmit={handleAccept} className="mt-3 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste 32-hex handover token or QR URL..."
              className="flex-1 rounded-lg border border-[#EDE6D6] px-3 py-2 font-mono text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#EDE6D6] bg-white px-4 py-2 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
            >
              <QrCode className="h-4 w-4" />
              Scan QR
            </button>
            <button
              type="submit"
              disabled={accepting}
              className="rounded-lg bg-neutral-900 px-5 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {accepting ? "Accepting..." : "Accept"}
            </button>
          </div>
          {acceptError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {acceptError}
            </p>
          )}
        </form>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2">
        {(["All", "Pending", "Accepted"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === tab
                ? "bg-neutral-900 text-white"
                : "border border-[#EDE6D6] bg-white text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Transfer Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {loadError}
        </div>
      ) : filteredTransfers.length === 0 ? (
        <div className="rounded-2xl border border-[#EDE6D6] bg-white p-8 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <p className="text-[15px] font-semibold text-neutral-900">
            No transfers found
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            Pending or accepted handover transfers will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredTransfers.map((tr) => {
            const chipClass =
              tr.status === "Accepted"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : tr.status === "Expired"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-amber-200 bg-amber-50 text-amber-800";
            return (
              <div
                key={tr.token}
                className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[15px] font-semibold text-neutral-900">
                    {tr.batchCode}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${chipClass}`}
                  >
                    {tr.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-neutral-700">
                  {tr.honeyType} &middot; <strong>{tr.quantityKg} kg</strong>
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  From: <strong>{tr.fromName}</strong>
                </p>
                {tr.acceptedAt && (
                  <p className="mt-1 text-xs text-neutral-500">
                    Accepted: {new Date(tr.acceptedAt).toLocaleString()}
                  </p>
                )}
                {tr.status === "Pending" && (
                  <button
                    type="button"
                    onClick={() => setTokenInput(tr.token)}
                    className="mt-3 rounded-lg border border-[#EDE6D6] bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                  >
                    Use token
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Camera Scanner Modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-neutral-800" />
                <h3 className="text-[15px] font-semibold text-neutral-900">
                  Scan Handover QR
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={handleToggleTorch}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      torchOn
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-[#EDE6D6] bg-white text-neutral-700"
                    }`}
                  >
                    <Flashlight className="h-3.5 w-3.5" />
                    Torch
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopCameraTracks();
                    setScannerOpen(false);
                  }}
                  className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Full-frame non-mirrored video + matching dashed yellow guide */}
            <div className="relative overflow-hidden rounded-xl border-2 border-neutral-900 bg-neutral-950">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="h-64 w-full object-contain bg-black"
              />
              <div className="pointer-events-none absolute inset-3 rounded-lg border-2 border-dashed border-amber-300/90" />
            </div>

            <p className="text-center text-xs font-medium text-neutral-700">
              {scanStatus}
            </p>

            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {modalError}
              </div>
            )}

            {/* Upload QR Image Fallback */}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#EDE6D6] bg-white py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50">
              <Upload className="h-3.5 w-3.5" />
              Upload QR image
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadQrImage}
                className="hidden"
              />
            </label>

            {/* Manual Token Entry + Done */}
            <div className="flex gap-2">
              <input
                type="text"
                value={manualModalInput}
                onChange={(e) => setManualModalInput(e.target.value)}
                placeholder="Or enter 32-hex token manually..."
                className="flex-1 rounded-lg border border-[#EDE6D6] px-3 py-1.5 font-mono text-xs text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleManualDone}
                className="rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TransfersPage() {
  return (
    <RouteGuard allowedRoles={["aggregator"]}>
      <AppShell>
        <Suspense
          fallback={
            <div className="h-48 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white" />
          }
        >
          <TransfersContent />
        </Suspense>
      </AppShell>
    </RouteGuard>
  );
}
