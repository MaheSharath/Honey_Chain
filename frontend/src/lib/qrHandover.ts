import jsQR from "jsqr";

const TOKEN_REGEX = /[a-f0-9]{32}/i;

/**
 * Extracts a 32-hex handover token from a bare token string or any URL.
 * Returns lowercase 32-hex token, or null if not found.
 */
export function parseHandoverToken(raw: string): string | null {
  const match = raw.trim().match(TOKEN_REGEX);
  return match ? match[0].toLowerCase() : null;
}

interface BarcodeDetectorLike {
  detect: (
    source: HTMLCanvasElement | HTMLVideoElement | ImageBitmap
  ) => Promise<Array<{ rawValue?: string }>>;
}

function getBarcodeDetector(): BarcodeDetectorLike | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
  };
  if (!win.BarcodeDetector) return null;
  try {
    return new win.BarcodeDetector({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

/**
 * Decodes a QR code from an offscreen canvas using native BarcodeDetector
 * when available, falling back to jsQR with inversionAttempts: "attemptBoth".
 */
export async function decodeQrFromCanvas(
  canvas: HTMLCanvasElement
): Promise<string | null> {
  const detector = getBarcodeDetector();
  if (detector) {
    try {
      const results = await detector.detect(canvas);
      if (results.length > 0 && results[0].rawValue) {
        return results[0].rawValue;
      }
    } catch {
      // Fall through to jsQR
    }
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
    inversionAttempts: "attemptBoth",
  });
  return decoded?.data ?? null;
}

/**
 * Decodes a QR code from an uploaded image file without downscaling below 720px.
 */
export async function decodeQrFromImageFile(
  file: File
): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const shortSide = Math.min(bitmap.width, bitmap.height);
    const scale = shortSide < 720 && shortSide > 0 ? 720 / shortSide : 1;
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0, width, height);
    return await decodeQrFromCanvas(canvas);
  } finally {
    bitmap.close();
  }
}
