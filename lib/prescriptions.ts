import { promises as fs } from "fs";
import path from "path";
import { getMongoClient, getDbName, hasMongo } from "./mongodb";

/**
 * Prescription consultations store. Holds patient details + generated Kundali +
 * selected remedies + gemstone for each visit. One patient (mobile) can have
 * unlimited consultations; old ones are never overwritten (append-only).
 * MongoDB when configured, else a JSON file (same pattern as bookings).
 */

export interface RemedyRow {
  planet: string;
  remedies: string[];
  notes: string;
  /** Optional admin-defined count/frequency picked per remedy (e.g. "Path"
   *  → "11"), keyed by the remedy's title. Omitted/blank when not set. */
  remedyCounts?: Record<string, string>;
}

export interface GemstonePick {
  planet: string;
  stone: string;
  weight: string;
  metal: string;
  finger: string;
  day: string;
  mantra: string;
  /** Optional pricing selection (carat × grade rate) — all optional so older records load fine. */
  carat?: string;
  grade?: string;
  rateA?: number;
  rateB?: number;
  rateC?: number;
  /** Catalog gemstone/upratna picked (id from the "gemstones" content collection) and
   *  its type, kept for reference only — NOT used to recompute price. */
  itemId?: string;
  kind?: "gemstone" | "upratna";
  /** Selected rate option's id (from that catalog item's `rates` list) — reference only. */
  rateId?: string;
  /** Snapshot of the selected rate's label + price at the moment it was chosen.
   *  Printed/saved as-is; later admin edits or deletions to the catalog rate
   *  NEVER change an already-saved prescription's price. */
  rateLabel?: string;
  price?: number;
}

/** One Anushthan (ritual) added to a prescription. */
export interface AnushthanPick {
  title: string;
  purpose: string;
  dakshina: string;
}

export interface Consultation {
  id: string;
  patientName: string;
  mobile: string;
  gender: string;
  dob: string;
  tob: string;
  place: string;
  astrologer: string;
  // Panchang / dasha lines from the pad (right column)
  mahadasha: string;
  antardasha: string;
  pratyantar: string;
  dosha: string;
  yog: string;
  kundali: unknown; // full computeKundli() JSON — lagna + every planet's house
  rows: RemedyRow[];
  gemstones: GemstonePick[];
  anushthan?: AnushthanPick[];
  notes: string;
  createdAt: string;
}

type Doc = { _id: string; items: Consultation[] };
const DOC_ID = "consultations";
const FILE = path.join(process.cwd(), "data", "consultations.json");

async function mongoColl() {
  const client = await getMongoClient();
  return client.db(getDbName()).collection<Doc>("content");
}

export async function readConsultations(): Promise<Consultation[]> {
  try {
    if (hasMongo()) {
      const doc = await (await mongoColl()).findOne({ _id: DOC_ID });
      return doc?.items ?? [];
    }
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    // A missing local JSON file is normal in development; a MongoDB failure is not.
    if (process.env.MONGODB_URI || process.env.NODE_ENV === "production") {
      console.error("[prescriptions] read failed:", err);
      throw err;
    }
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    console.error("[prescriptions] local read failed:", err);
    throw err;
  }
}

async function writeConsultations(items: Consultation[]): Promise<void> {
  if (hasMongo()) {
    await (await mongoColl()).updateOne({ _id: DOC_ID }, { $set: { items } }, { upsert: true });
    return;
  }
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(items, null, 2), "utf8");
}

export async function addConsultation(c: Consultation): Promise<void> {
  if (hasMongo()) {
    // Atomic insert avoids losing a consultation when two staff members save at once.
    await (await mongoColl()).updateOne(
      { _id: DOC_ID },
      { $push: { items: { $each: [c], $position: 0 } } },
      { upsert: true }
    );
    return;
  }
  const all = await readConsultations();
  await writeConsultations([c, ...all]); // newest first, never overwrite
}

export async function consultationsByMobile(mobile: string): Promise<Consultation[]> {
  const digits = mobile.replace(/\D/g, "").slice(-10);
  if (!digits) return [];
  return (await readConsultations()).filter((c) => c.mobile.replace(/\D/g, "").slice(-10) === digits);
}

/** Search by patient name OR mobile — across ALL saved records (any age).
 *  Name: case-insensitive, extra spaces ignored, every typed word must appear
 *  somewhere in the name (so "aarav sharma" finds "Sharma Aarav Kumar").
 *  Mobile: any 3+ digits typed match anywhere in the saved number. */
export async function searchConsultations(q: string): Promise<Consultation[]> {
  const norm = (t: string) => (t || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  const s = norm(q);
  if (!s) return [];
  const words = s.split(" ").filter(Boolean);
  const digits = q.replace(/\D/g, "");
  return (await readConsultations()).filter((c) => {
    const name = norm(c.patientName);
    if (words.every((w) => name.includes(w))) return true;
    const mob = String(c.mobile || "").replace(/\D/g, "");
    return digits.length >= 3 && mob.includes(digits.slice(-10));
  });
}

/** All consultations created today (newest first). */
export async function consultationsToday(): Promise<Consultation[]> {
  const today = new Date().toDateString();
  return (await readConsultations()).filter((c) => new Date(c.createdAt).toDateString() === today);
}

export async function getConsultation(id: string): Promise<Consultation | null> {
  return (await readConsultations()).find((c) => c.id === id) ?? null;
}

/** Consultations created on a specific local date (YYYY-MM-DD), newest first. */
export async function consultationsByDate(date: string): Promise<Consultation[]> {
  const target = new Date(`${date}T00:00:00`).toDateString();
  return (await readConsultations()).filter((c) => new Date(c.createdAt).toDateString() === target);
}

/** Permanently remove a consultation. */
export async function deleteConsultation(id: string): Promise<boolean> {
  const all = await readConsultations();
  const next = all.filter((c) => c.id !== id);
  if (next.length === all.length) return false;
  await writeConsultations(next);
  return true;
}

/** Update an existing consultation in place (used once a record has already been saved,
 *  so repeated Save/Share clicks on the same visit don't create duplicate entries). */
export async function updateConsultation(id: string, patch: Partial<Consultation>): Promise<boolean> {
  const all = await readConsultations();
  const idx = all.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  all[idx] = { ...all[idx], ...patch, id: all[idx].id, createdAt: all[idx].createdAt };
  await writeConsultations(all);
  return true;
}
