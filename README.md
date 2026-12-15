# HoneyChain

A responsive, multi-role web application for honey traceability with a **tamper-evident audit trail (hash-chained)** from hive to consumer jar.

---

## Roles & Flows

1. **Farmer (`/apiaries`, `/batches`, `/handover`):**
   - Sign in with `+91` 10-digit Indian phone & password (+ 6-digit OTP verification).
   - Register apiaries with auto-generated codes (`AP-OR2E4B3`), create honey batches (`HC-YYYY-XXXXXXXX`), and generate single-use 32-hex QR custody handover tokens with 24-hour expiry and WhatsApp sharing.
2. **Aggregator (`/transfers`):**
   - Scan QR codes or paste 32-hex handover tokens to accept batch custody.
   - Enforces single-use, unexpired, and non-self-acceptance rules with specific rejection reasons.
3. **Lab (`/lab`):**
   - Sign in with lab email & password.
   - Submit moisture %, pH, HMF mg/kg, diastase number, electrical conductivity, added sugar %, purity status, adulteration type, and optional certificate photo.
   - Evaluates purity verdicts (`Verified pure`, `Failed`, `Inconclusive`) against configurable Codex thresholds.
4. **Consumer (`/verify`, `/verify/:code`):**
   - Public, login-free verification using only the public projection (no phone, email, username, or lab contact).
   - Recomputes and verifies the entire `SHA-256(prev_hash + canonical JSON)` custody chain on every read.
   - Multi-language UI: **English**, **हिन्दी**, and **తెలుగు**.

---

## Seeded Demo Accounts & Data

On first run, `frontend/data/honeychain-v2.json` is automatically seeded with:
- **Farmer Ramesh:** Phone `9876543210`, Password `Password123!` — Apiary **Hive06 (`AP-OR2E4B3`)**, Andhra Pradesh, 8 hives, wild floral source.
- **Aggregator Suresh:** Phone `9876543211`, Password `Password123!` — 4 transfers in mixed states (2 accepted, 1 pending `ee55ff66778899001122334455667788`, 1 expired `00dead112233445566778899aabbccdd`).
- **Puri Lab:** Email `lab@purilab.in`, Password `Password123!` — 1 passing test (`HC-2026-65C119BF`) and 1 failing test (`HC-2026-CBAAF5D8`).
- **Public Verification Links:**
  - Passing batch: `/verify/HC-2026-65C119BF`
  - Failing batch: `/verify/HC-2026-CBAAF5D8`

---

## Local Setup

```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:3000`.

### Testing Camera QR Scanning from a Phone over LAN (HTTPS Required)
`navigator.mediaDevices.getUserMedia` requires a secure context (`https://` or `localhost`). When testing from a mobile phone over your local Wi-Fi LAN IP, run Next.js with a local dev TLS certificate or an HTTPS tunnel:
```bash
# Option A: Next.js built-in self-signed dev HTTPS
cd frontend
npx next dev --experimental-https -H 0.0.0.0 -p 3000

# Option B: Tunnel localhost:3000 via Cloudflare Tunnel
cloudflared tunnel --url http://127.0.0.1:3000
```

---

## Out of Scope (v1.1)

The following capabilities are intentionally deferred to **v1.1**:
- Payments & marketplace settlement
- IoT hive sensors
- Native mobile apps
- Real SMS gateway integration (Demo OTP banner is used in v1.0)
- Admin analytics dashboards
- Multi-farm tenancy
