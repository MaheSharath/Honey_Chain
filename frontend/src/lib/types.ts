export type UserRole = "farmer" | "aggregator" | "lab";
export type LanguageCode = "en" | "hi" | "te";

export interface UserRecord {
  id: string;
  role: UserRole;
  fullName: string;
  username?: string;
  labName?: string;
  phone?: string;
  email?: string;
  passwordHash: string;
  verified: boolean;
  language: LanguageCode;
  createdAt: string;
}

export type PublicUserProfile = Omit<UserRecord, "passwordHash">;

export interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

export interface OtpRecord {
  userId: string;
  code: string;
  expiresAt: number;
  lastSentAt: number;
}

export interface ApiaryRecord {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  state: string;
  district: string;
  village: string;
  pincode: string;
  floralSource: string;
  numHives: number;
  createdAt: string;
  updatedAt: string;
}

export type HoneyType = "Wild" | "Mustard" | "Multiflora" | "Acacia" | "Jamun";

export interface BatchRecord {
  id: string;
  code: string;
  ownerId: string;
  currentHolderId: string;
  currentHolderName: string;
  currentHolderRole: UserRole;
  apiaryId: string;
  apiaryCode: string;
  honeyType: HoneyType;
  floralSource: string;
  quantityKg: number;
  productionDate: string;
  notes?: string;
  verificationStatus: "Awaiting tests" | "Verified" | "Failed" | "Inconclusive";
  createdAt: string;
  updatedAt: string;
}

export interface HandoverTokenRecord {
  token: string;
  batchId: string;
  batchCode: string;
  issuedById: string;
  issuedByName: string;
  status: "Pending" | "Accepted" | "Invalidated";
  acceptedById?: string;
  acceptedByName?: string;
  acceptedAt?: string;
  expiresAt: number;
  createdAt: string;
}

export type CustodyEventType =
  | "Created"
  | "Handed over"
  | "Accepted"
  | "Lab test";

export interface CustodyEventRecord {
  id: string;
  batchId: string;
  batchCode: string;
  eventType: CustodyEventType;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  place: string;
  details: string;
  timestamp: string;
  prev_hash: string;
  hash: string;
}

export type PurityStatus = "Pure" | "Adulterated" | "Inconclusive";

export interface LabTestRecord {
  id: string;
  batchId: string;
  batchCode: string;
  labUserId: string;
  labName: string;
  moisturePct: number;
  ph: number;
  hmfMgKg: number;
  diastaseNumber: number;
  electricalConductivity: number;
  sugarPct: number;
  purityStatus: PurityStatus;
  adulterationType?: string;
  notes?: string;
  certificatePhoto?: string;
  verdict: "Verified pure" | "Failed" | "Inconclusive";
  failedThresholds: string[];
  timestamp: string;
}

export interface ProblemReportRecord {
  id: string;
  batchCode: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface VerdictConfig {
  maxMoisturePct: number;
  maxHmfMgKg: number;
  minDiastaseNumber: number;
  maxSugarPct: number;
}

export interface HoneyChainDb {
  users: UserRecord[];
  sessions: SessionRecord[];
  otps: OtpRecord[];
  apiaries: ApiaryRecord[];
  batches: BatchRecord[];
  handoverTokens: HandoverTokenRecord[];
  custodyEvents: CustodyEventRecord[];
  labTests: LabTestRecord[];
  problemReports: ProblemReportRecord[];
  verdictConfig: VerdictConfig;
  seeded?: boolean;
}
