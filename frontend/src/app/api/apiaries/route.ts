import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  writeDb,
} from "@/lib/serverDb";

const BASE32_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function generateApiaryCode(state: string): string {
  const letters = state.replace(/[^a-zA-Z]/g, "").toUpperCase();
  const initials =
    letters.length >= 2
      ? letters.slice(0, 2)
      : (letters + "XX").slice(0, 2);
  let suffix = "";
  const bytes = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) {
    suffix += BASE32_CHARS[bytes[i] % BASE32_CHARS.length];
  }
  return `AP-${initials}${suffix}`;
}

export async function GET() {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "farmer") {
    return NextResponse.json({ error: "Farmer access required" }, { status: 403 });
  }

  const apiaries = db.apiaries.filter((a) => a.ownerId === user.id);
  return NextResponse.json({ apiaries });
}

export async function POST(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified) return NextResponse.json({ error: "Not verified" }, { status: 403 });
  if (user.role !== "farmer") {
    return NextResponse.json({ error: "Farmer access required" }, { status: 403 });
  }

  const body = (await req.json()) as {
    name?: string;
    state?: string;
    district?: string;
    village?: string;
    pincode?: string;
    floralSource?: string;
    numHives?: number;
  };

  const fieldErrors: Record<string, string> = {};
  const name = body.name?.trim() || "";
  const state = body.state?.trim() || "";
  const district = body.district?.trim() || "";
  const village = body.village?.trim() || "";
  const pincode = body.pincode?.trim() || "";
  const floralSource = body.floralSource?.trim() || "";
  const numHives = Number(body.numHives);

  if (name.length < 2) fieldErrors.name = "Apiary name is required";
  if (state.length < 2) fieldErrors.state = "State is required";
  if (district.length < 2) fieldErrors.district = "District is required";
  if (village.length < 2) fieldErrors.village = "Village is required";
  if (!/^\d{6}$/.test(pincode)) fieldErrors.pincode = "Enter a 6-digit pincode";
  if (floralSource.length < 2) fieldErrors.floralSource = "Floral source is required";
  if (!Number.isInteger(numHives) || numHives < 1 || numHives > 5000) {
    fieldErrors.numHives = "Enter a valid number of hives (1–5000)";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "Please fix the highlighted fields", fieldErrors },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const apiary = {
    id: `apr_${crypto.randomBytes(6).toString("hex")}`,
    ownerId: user.id,
    code: generateApiaryCode(state),
    name,
    state,
    district,
    village,
    pincode,
    floralSource,
    numHives,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.apiaries.push(apiary);
  writeDb(db);

  return NextResponse.json({ apiary }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified || user.role !== "farmer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as {
    id?: string;
    name?: string;
    state?: string;
    district?: string;
    village?: string;
    pincode?: string;
    floralSource?: string;
    numHives?: number;
  };

  const target = db.apiaries.find(
    (a) => a.id === body.id && a.ownerId === user.id
  );
  if (!target) {
    return NextResponse.json({ error: "Apiary not found" }, { status: 404 });
  }

  const fieldErrors: Record<string, string> = {};
  const name = body.name?.trim() || "";
  const state = body.state?.trim() || "";
  const district = body.district?.trim() || "";
  const village = body.village?.trim() || "";
  const pincode = body.pincode?.trim() || "";
  const floralSource = body.floralSource?.trim() || "";
  const numHives = Number(body.numHives);

  if (name.length < 2) fieldErrors.name = "Apiary name is required";
  if (state.length < 2) fieldErrors.state = "State is required";
  if (district.length < 2) fieldErrors.district = "District is required";
  if (village.length < 2) fieldErrors.village = "Village is required";
  if (!/^\d{6}$/.test(pincode)) fieldErrors.pincode = "Enter a 6-digit pincode";
  if (floralSource.length < 2) fieldErrors.floralSource = "Floral source is required";
  if (!Number.isInteger(numHives) || numHives < 1 || numHives > 5000) {
    fieldErrors.numHives = "Enter a valid number of hives (1–5000)";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "Please fix the highlighted fields", fieldErrors },
      { status: 400 }
    );
  }

  target.name = name;
  target.state = state;
  target.district = district;
  target.village = village;
  target.pincode = pincode;
  target.floralSource = floralSource;
  target.numHives = numHives;
  target.updatedAt = new Date().toISOString();

  writeDb(db);
  return NextResponse.json({ apiary: target });
}

export async function DELETE(req: NextRequest) {
  const { db, user } = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.verified || user.role !== "farmer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  const target = db.apiaries.find((a) => a.id === id && a.ownerId === user.id);
  if (!target) {
    return NextResponse.json({ error: "Apiary not found" }, { status: 404 });
  }

  if (db.batches.some((b) => b.apiaryId === target.id)) {
    return NextResponse.json(
      { error: "Cannot delete an apiary that has honey batches linked to it" },
      { status: 409 }
    );
  }

  db.apiaries = db.apiaries.filter((a) => a.id !== target.id);
  writeDb(db);
  return NextResponse.json({ ok: true });
}
