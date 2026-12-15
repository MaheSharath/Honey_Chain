import fs from "fs";
import path from "path";
import crypto from "crypto";
import { cookies } from "next/headers";
import {
  CustodyEventRecord,
  HoneyChainDb,
  PublicUserProfile,
  UserRecord,
  VerdictConfig,
} from "./types";
import { buildSeedData } from "./seedData";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "honeychain-v2.json");
export const SESSION_COOKIE_NAME = "hc_session";

export const DEFAULT_VERDICT_CONFIG: VerdictConfig = {
  maxMoisturePct: 20,
  maxHmfMgKg: 80,
  minDiastaseNumber: 8,
  maxSugarPct: 5,
};

function createEmptyDb(): HoneyChainDb {
  return {
    users: [],
    sessions: [],
    otps: [],
    apiaries: [],
    batches: [],
    handoverTokens: [],
    custodyEvents: [],
    labTests: [],
    problemReports: [],
    verdictConfig: { ...DEFAULT_VERDICT_CONFIG },
    seeded: false,
  };
}

export function readDb(): HoneyChainDb {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const seededDb = buildSeedData({ hashPassword, computeEventHash });
      writeDb(seededDb);
      return seededDb;
    }
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<HoneyChainDb>;
    return {
      users: parsed.users ?? [],
      sessions: parsed.sessions ?? [],
      otps: parsed.otps ?? [],
      apiaries: parsed.apiaries ?? [],
      batches: parsed.batches ?? [],
      handoverTokens: parsed.handoverTokens ?? [],
      custodyEvents: parsed.custodyEvents ?? [],
      labTests: parsed.labTests ?? [],
      problemReports: parsed.problemReports ?? [],
      verdictConfig: parsed.verdictConfig ?? { ...DEFAULT_VERDICT_CONFIG },
      seeded: Boolean(parsed.seeded),
    };
  } catch {
    return createEmptyDb();
  }
}

export function writeDb(db: HoneyChainDb): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function sortKeysRecursively(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysRecursively);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      out[k] = sortKeysRecursively((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

export function computeEventHash(
  prevHash: string,
  eventPayload: Omit<CustodyEventRecord, "prev_hash" | "hash">
): string {
  const canonical = JSON.stringify(sortKeysRecursively(eventPayload));
  return crypto
    .createHash("sha256")
    .update(prevHash + canonical)
    .digest("hex");
}

export function toPublicUser(user: UserRecord): PublicUserProfile {
  const { passwordHash: _omit, ...rest } = user;
  return rest;
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function createSessionForUser(db: HoneyChainDb, userId: string): string {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push({
    token,
    userId,
    expiresAt: now + 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

export async function getAuthenticatedUser(): Promise<{
  db: HoneyChainDb;
  user: UserRecord | null;
  sessionToken: string | null;
}> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  const db = readDb();

  if (!sessionToken) {
    return { db, user: null, sessionToken: null };
  }

  const now = Date.now();
  const session = db.sessions.find(
    (s) => s.token === sessionToken && s.expiresAt > now
  );
  if (!session) {
    return { db, user: null, sessionToken };
  }

  const user = db.users.find((u) => u.id === session.userId) ?? null;
  return { db, user, sessionToken };
}
