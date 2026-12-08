import { randomUUID } from "node:crypto";
import { rootCertificates } from "node:tls";
import { SUPABASE_DATABASE_CA } from "./supabaseCa.js";

/**
 * Per-person access codes, stored in Supabase (table observation_codes).
 * Only access metadata lives here: a hash of the code, its last four
 * characters, a label, dates, and counts. Never lesson text or notes.
 */
export type CodeRecord = {
  id: string;
  framework: string;
  label: string;
  codeHint: string;
  createdAt: Date;
  expiresAt: Date;
  draftLimit: number;
  draftsUsed: number;
  lookForsUsed: number;
  signIns: number;
  firstUsedAt: Date | null;
  lastUsedAt: Date | null;
  disabled: boolean;
};

export interface CodeStore {
  findByHash(framework: string, hash: string): Promise<CodeRecord | null>;
  findById(id: string): Promise<CodeRecord | null>;
  create(input: { framework: string; hash: string; hint: string; label: string; expiresAt: Date; draftLimit: number }): Promise<CodeRecord>;
  list(framework: string): Promise<CodeRecord[]>;
  disable(id: string): Promise<CodeRecord | null>;
  remove(id: string): Promise<boolean>;
  /** Counts a sign-in with this code. */
  touchSignIn(id: string): Promise<void>;
  /** Counts a look-for run. Returns false if the code is no longer active. */
  touchLookFor(id: string): Promise<boolean>;
  /** Takes one write-up from the allowance. Returns false if none are left or the code ended. */
  claimDraft(id: string): Promise<boolean>;
  /** Gives a write-up back when the AI step failed. */
  refundDraft(id: string): Promise<void>;
}

export function codeEnded(r: CodeRecord, now = Date.now()): boolean {
  return r.disabled || r.expiresAt.getTime() <= now || r.draftsUsed >= r.draftLimit;
}

const fields = `id, framework, label, code_hint AS "codeHint", created_at AS "createdAt",
  expires_at AS "expiresAt", draft_limit AS "draftLimit", drafts_used AS "draftsUsed",
  look_fors_used AS "lookForsUsed", sign_ins AS "signIns", first_used_at AS "firstUsedAt",
  last_used_at AS "lastUsedAt", disabled`;
const active = "NOT disabled AND expires_at > now()";

type Pool = { query: (sql: string, values?: unknown[]) => Promise<{ rows: CodeRecord[]; rowCount: number | null }> };

/** Exported for a local database check; the app always uses verified TLS. */
export function postgresStore(url: string, options: { tls?: boolean } = {}): CodeStore {
  let pool: Promise<Pool> | undefined;
  const db = () => {
    pool ??= import("pg").then(({ default: pg }) => {
      const p = new pg.Pool({
        connectionString: url,
        max: 3,
        connectionTimeoutMillis: 8000,
        idleTimeoutMillis: 30_000,
        ssl: options.tls === false ? false : { rejectUnauthorized: true, ca: [...rootCertificates, SUPABASE_DATABASE_CA] },
      });
      p.on("error", () => console.log(JSON.stringify({ codes: "pool_error" })));
      return p as unknown as Pool;
    });
    return pool;
  };
  const one = async (sql: string, values: unknown[]) => (await (await db()).query(sql, values)).rows[0] ?? null;
  const count = async (sql: string, values: unknown[]) => (await (await db()).query(sql, values)).rowCount ?? 0;
  return {
    findByHash: (framework, hash) => one(`SELECT ${fields} FROM public.observation_codes WHERE framework = $1 AND code_hash = $2`, [framework, hash]),
    findById: id => one(`SELECT ${fields} FROM public.observation_codes WHERE id = $1`, [id]),
    async create({ framework, hash, hint, label, expiresAt, draftLimit }) {
      const r = await one(`INSERT INTO public.observation_codes (framework, code_hash, code_hint, label, expires_at, draft_limit)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${fields}`, [framework, hash, hint, label, expiresAt, draftLimit]);
      if (!r) throw new Error("Code not created");
      return r;
    },
    async list(framework) {
      return (await (await db()).query(`SELECT ${fields} FROM public.observation_codes WHERE framework = $1 ORDER BY created_at DESC`, [framework])).rows;
    },
    disable: id => one(`UPDATE public.observation_codes SET disabled = true WHERE id = $1 RETURNING ${fields}`, [id]),
    remove: async id => (await count("DELETE FROM public.observation_codes WHERE id = $1", [id])) > 0,
    async touchSignIn(id) {
      await count(`UPDATE public.observation_codes SET sign_ins = sign_ins + 1,
        first_used_at = COALESCE(first_used_at, now()), last_used_at = now() WHERE id = $1`, [id]);
    },
    touchLookFor: async id => (await count(`UPDATE public.observation_codes SET look_fors_used = look_fors_used + 1,
        first_used_at = COALESCE(first_used_at, now()), last_used_at = now() WHERE id = $1 AND ${active}`, [id])) > 0,
    // One conditional UPDATE keeps two open tabs from going past the allowance.
    claimDraft: async id => (await count(`UPDATE public.observation_codes SET drafts_used = drafts_used + 1,
        first_used_at = COALESCE(first_used_at, now()), last_used_at = now()
        WHERE id = $1 AND ${active} AND drafts_used < draft_limit`, [id])) > 0,
    async refundDraft(id) {
      await count("UPDATE public.observation_codes SET drafts_used = GREATEST(drafts_used - 1, 0) WHERE id = $1", [id]);
    },
  };
}

/** In-memory store for tests only (CODE_STORE=memory). */
export function memoryStore(): CodeStore {
  const rows = new Map<string, CodeRecord & { hash: string }>();
  const pub = (r?: CodeRecord & { hash: string }): CodeRecord | null => {
    if (!r) return null;
    const { hash: _hash, ...rest } = r;
    return { ...rest };
  };
  const isActive = (r: CodeRecord) => !r.disabled && r.expiresAt.getTime() > Date.now();
  const used = (r: CodeRecord) => { r.firstUsedAt ??= new Date(); r.lastUsedAt = new Date(); };
  return {
    findByHash: async (framework, hash) => pub([...rows.values()].find(r => r.framework === framework && r.hash === hash)),
    findById: async id => pub(rows.get(id)),
    async create({ framework, hash, hint, label, expiresAt, draftLimit }) {
      if ([...rows.values()].some(r => r.hash === hash)) throw new Error("duplicate");
      const r = { id: randomUUID(), framework, hash, codeHint: hint, label, createdAt: new Date(), expiresAt, draftLimit,
        draftsUsed: 0, lookForsUsed: 0, signIns: 0, firstUsedAt: null, lastUsedAt: null, disabled: false };
      rows.set(r.id, r);
      return pub(r)!;
    },
    list: async framework => [...rows.values()].filter(r => r.framework === framework)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(r => pub(r)!),
    async disable(id) { const r = rows.get(id); if (r) r.disabled = true; return pub(r); },
    remove: async id => rows.delete(id),
    async touchSignIn(id) { const r = rows.get(id); if (r) { r.signIns++; used(r); } },
    async touchLookFor(id) { const r = rows.get(id); if (!r || !isActive(r)) return false; r.lookForsUsed++; used(r); return true; },
    async claimDraft(id) {
      const r = rows.get(id);
      if (!r || !isActive(r) || r.draftsUsed >= r.draftLimit) return false;
      r.draftsUsed++; used(r); return true;
    },
    async refundDraft(id) { const r = rows.get(id); if (r && r.draftsUsed > 0) r.draftsUsed--; },
  };
}

let cached: { key: string; store: CodeStore | null } | undefined;

/** The store, or null when per-person codes aren't set up in this project. */
export function codeStore(): CodeStore | null {
  const key = process.env.CODE_STORE === "memory" ? "memory" : (process.env.SUPABASE_DATABASE_URL ?? "");
  if (cached?.key === key) return cached.store;
  const store = key === "memory" ? memoryStore() : key ? postgresStore(key) : null;
  cached = { key, store };
  return store;
}

/** Tests: start from an empty in-memory store. */
export function resetCodeStoreForTests(): void {
  cached = undefined;
}
