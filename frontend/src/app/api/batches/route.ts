import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  computeEventHash,
  getAuthenticatedUser,
  writeDb,
} from "@/lib/serverDb";
import { CustodyEventRecord, HoneyType } from "@/lib/types";

const ALLOWED_TYPES: HoneyType[] = [
  "Wild",
  "Mustard",
  "Multiflora",
  "Acacia",
  "Jamun",
];

function generateBatchCode(productionDate: string): string {
  const year = productionDate.slice(0, 4) || String(new Date().getFullYear());
  const hex = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `HC-${year}-${hex}`;
}

export async function GET() {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "farmer") {
    return NextResponse.json({ error: "Farmer access required" }, { status: 403 });
  }

  const batches = db.batches
    .filter((b) => b.ownerId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({ batches });
}

export async function POST(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "farmer") {
    return NextResponse.json({ error: "Farmer access required" }, { status: 403 });
  }

  const body = (await req.json()) as {
    apiaryId?: string;
    honeyType?: HoneyType;
    floralSource?: string;
    quantityKg?: number;
    productionDate?: string;
    notes?: string;
  };

  const fieldErrors: Record<string, string> = {};
  const apiary = db.apiaries.find(
    (a) => a.id === body.apiaryId && a.ownerId === user.id
  );
  if (!apiary) {
    fieldErrors.apiaryId = "Select one of your registered apiaries";
  }

  if (!body.honeyType || !ALLOWED_TYPES.includes(body.honeyType)) {
    fieldErrors.honeyType = "Select a valid honey type";
  }

  const floralSource = body.floralSource?.trim() || "";
  if (floralSource.length < 2) {
    fieldErrors.floralSource = "Floral source is required";
  }

  const quantityKg = Number(body.quantityKg);
  if (!Number.isFinite(quantityKg) || quantityKg < 0.1 || quantityKg > 5000) {
    fieldErrors.quantityKg = "Quantity must be between 0.1 and 5000 kg";
  }

  const productionDate = body.productionDate?.trim() || "";
  const todayStr = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(productionDate)) {
    fieldErrors.productionDate = "Enter a valid production date";
  } else if (productionDate > todayStr) {
    fieldErrors.productionDate = "Production date cannot be in the future";
  }

  if (Object.keys(fieldErrors).length > 0 || !apiary) {
    return NextResponse.json(
      { error: "Please fix the highlighted fields", fieldErrors },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const batchId = `bat_${crypto.randomBytes(6).toString("hex")}`;
  const code = generateBatchCode(productionDate);

  const batch = {
    id: batchId,
    code,
    ownerId: user.id,
    currentHolderId: user.id,
    currentHolderName: user.fullName,
    currentHolderRole: "farmer" as const,
    apiaryId: apiary.id,
    apiaryCode: apiary.code,
    honeyType: body.honeyType!,
    floralSource,
    quantityKg: Number(quantityKg.toFixed(2)),
    productionDate,
    notes: body.notes?.trim() || undefined,
    verificationStatus: "Awaiting tests" as const,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const genesisPrevHash = "0".repeat(64);
  const eventBase = {
    id: `evt_${crypto.randomBytes(6).toString("hex")}`,
    batchId,
    batchCode: code,
    eventType: "Created" as const,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: "farmer" as const,
    place: `${apiary.village}, ${apiary.district}, ${apiary.state}`,
    details: `Harvested ${batch.quantityKg} kg of ${batch.honeyType} (${batch.floralSource}) honey at ${apiary.name}`,
    timestamp: nowIso,
  };

  const custodyEvent: CustodyEventRecord = {
    ...eventBase,
    prev_hash: genesisPrevHash,
    hash: computeEventHash(genesisPrevHash, eventBase),
  };

  db.batches.push(batch);
  db.custodyEvents.push(custodyEvent);
  writeDb(db);

  return NextResponse.json({ batch, custodyEvent }, { status: 201 });
}
