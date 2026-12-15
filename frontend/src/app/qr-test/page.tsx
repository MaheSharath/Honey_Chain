"use client";

import React, { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { AppShell } from "@/components/AppShell";
import { decodeQrFromCanvas, parseHandoverToken } from "@/lib/qrHandover";

const SAMPLE_TOKEN = "ee55ff66778899001122334455667788";

export default function QrRoundTripTestPage() {
  const [decodedRaw, setDecodedRaw] = useState<string | null>(null);
  const [parsedToken, setParsedToken] = useState<string | null>(null);
  const [status, setStatus] = useState<"running" | "pass" | "fail">("running");

  const runRoundTrip = async () => {
    setStatus("running");
    const canvas = document.getElementById(
      "qr-roundtrip-canvas"
    ) as HTMLCanvasElement | null;
    if (!canvas) {
      setStatus("fail");
      return;
    }
    const raw = await decodeQrFromCanvas(canvas);
    const parsed = raw ? parseHandoverToken(raw) : null;
    setDecodedRaw(raw);
    setParsedToken(parsed);
    setStatus(parsed === SAMPLE_TOKEN ? "pass" : "fail");
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      runRoundTrip();
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  return (
    <AppShell>
      <div className="mx-auto max-w-md space-y-4">
        <div className="rounded-2xl border border-[#EDE6D6] bg-white p-6 shadow-sm space-y-4">
          <h1 className="text-xl font-semibold text-neutral-900">
            QR Handover Round-Trip Test
          </h1>
          <div className="flex justify-center rounded-xl border border-[#EDE6D6] bg-white p-4">
            <QRCodeCanvas
              id="qr-roundtrip-canvas"
              value={SAMPLE_TOKEN}
              size={280}
              level="M"
              marginSize={4}
              bgColor="#ffffff"
              fgColor="#000000"
              style={{ imageRendering: "pixelated" }}
            />
          </div>
          <div className="space-y-1 text-xs">
            <p>
              <strong>Expected:</strong>{" "}
              <span className="font-mono">{SAMPLE_TOKEN}</span>
            </p>
            <p>
              <strong>Decoded:</strong>{" "}
              <span className="font-mono">{decodedRaw ?? "—"}</span>
            </p>
            <p>
              <strong>Parsed:</strong>{" "}
              <span className="font-mono">{parsedToken ?? "—"}</span>
            </p>
          </div>
          <div
            className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
              status === "pass"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : status === "fail"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            {status === "pass"
              ? "ROUND-TRIP PASS: Canvas QR decoded & matched sample token"
              : status === "fail"
                ? "ROUND-TRIP FAIL"
                : "Running round-trip decode..."}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
