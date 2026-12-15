"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { t } from "@/lib/i18n";
import { Camera, QrCode, Search, X } from "lucide-react";

function extractBatchCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      const parts = url.pathname.split("/").filter(Boolean);
      return decodeURIComponent(parts[parts.length - 1] || "");
    }
  } catch {
    // ignore
  }
  if (trimmed.includes("/verify/")) {
    return decodeURIComponent(trimmed.split("/verify/").pop() || "");
  }
  return trimmed.toUpperCase();
}

export default function PublicVerifyLandingPage() {
  const router = useRouter();
  const { language } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = extractBatchCode(code);
    if (!cleaned) {
      setError("Enter a batch code printed on your honey jar (e.g. HC-2026-65C119BF)");
      return;
    }
    router.push(`/verify/${encodeURIComponent(cleaned)}`);
  };

  useEffect(() => {
    if (!scannerOpen) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    setCameraError(null);

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not available in this browser.");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const win = window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (
              img: HTMLVideoElement
            ) => Promise<Array<{ rawValue?: string }>>;
          };
        };
        if (win.BarcodeDetector && videoRef.current) {
          const detector = new win.BarcodeDetector({ formats: ["qr_code"] });
          timer = setInterval(async () => {
            if (!videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                const decoded = extractBatchCode(codes[0].rawValue);
                if (decoded) {
                  setScannerOpen(false);
                  router.push(`/verify/${encodeURIComponent(decoded)}`);
                }
              }
            } catch {
              // ignore frame errors
            }
          }, 500);
        }
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? err.message
            : "Camera permission denied. Enter the batch code manually."
        );
      }
    }

    startCamera();
    return () => {
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
    };
  }, [router, scannerOpen]);

  return (
    <AppShell>
      <div className="mx-auto max-w-xl py-8">
        <div className="rounded-2xl border border-[#EDE6D6] bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-8">
          <div className="text-center">
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-800">
              {t(language, "auditTrailChip")}
            </span>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
              {t(language, "verifyYourHoney")}
            </h1>
            <p className="mt-1.5 text-sm text-neutral-600">
              {t(language, "verifySubline")}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="HC-2026-65C119BF"
                className="w-full rounded-lg border border-[#EDE6D6] py-2 pl-9 pr-3 font-mono text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600">{error}</p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-neutral-900 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800"
              >
                {t(language, "verifyBtn")}
              </button>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#EDE6D6] bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
              >
                <QrCode className="h-4 w-4" />
                {t(language, "scanQrBtn")}
              </button>
            </div>
          </form>

          <div className="mt-6 border-t border-[#EDE6D6] pt-4 text-center text-xs text-neutral-500">
            Format: <span className="font-mono">HC-YYYY-XXXXXXXX</span> &middot;{" "}
            <Link href="/login" className="font-semibold text-neutral-900 underline">
              Producer / Lab Sign in
            </Link>
          </div>
        </div>
      </div>

      {scannerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-neutral-800" />
                <h3 className="text-[15px] font-semibold text-neutral-900">
                  Scan Honey Jar QR
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(false)}
                className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative overflow-hidden rounded-xl border-2 border-neutral-900 bg-neutral-950">
              <video
                ref={videoRef}
                muted
                playsInline
                className="h-56 w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-4 rounded-lg border-2 border-dashed border-amber-300/80" />
            </div>

            <p className="mt-2.5 text-center text-xs font-medium text-neutral-700">
              Point your camera at the QR code
            </p>

            {cameraError && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                {cameraError}
              </div>
            )}

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Manual batch code..."
                className="flex-1 rounded-lg border border-[#EDE6D6] px-3 py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const cleaned = extractBatchCode(code);
                  if (cleaned) {
                    setScannerOpen(false);
                    router.push(`/verify/${encodeURIComponent(cleaned)}`);
                  }
                }}
                className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Go
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
