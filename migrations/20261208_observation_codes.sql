-- Supabase migration for per-person Full Circle Observation access codes.
-- Apply explicitly (not as application startup DDL). Access metadata only:
-- no lesson text, notes, teacher names, or write-ups are ever stored here.
CREATE TABLE public.observation_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  framework text NOT NULL CHECK (framework IN ('MA', 'NC', 'NATIONAL')),
  code_hash text NOT NULL UNIQUE,
  code_hint text NOT NULL,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  draft_limit integer NOT NULL DEFAULT 15 CHECK (draft_limit BETWEEN 1 AND 10000),
  drafts_used integer NOT NULL DEFAULT 0 CHECK (drafts_used >= 0),
  look_fors_used integer NOT NULL DEFAULT 0 CHECK (look_fors_used >= 0),
  sign_ins integer NOT NULL DEFAULT 0 CHECK (sign_ins >= 0),
  first_used_at timestamptz,
  last_used_at timestamptz,
  disabled boolean NOT NULL DEFAULT false
);
CREATE INDEX observation_codes_framework_idx ON public.observation_codes (framework, created_at DESC);
ALTER TABLE public.observation_codes ENABLE ROW LEVEL SECURITY;
-- No browser-facing policies: only the trusted server connection can use this table.
REVOKE ALL ON public.observation_codes FROM anon, authenticated;
