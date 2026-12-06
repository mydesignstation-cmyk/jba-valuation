-- Field Visit PDF cache (lazy, version-guarded). Additive only: creates a new
-- table, touches no existing table or data. Rows are regenerable cache.
CREATE TABLE IF NOT EXISTS "field_visit_pdf_cache" (
  "case_id" uuid PRIMARY KEY NOT NULL,
  "version" integer DEFAULT 0 NOT NULL,
  "pdf_bytes" bytea,
  "stored_at" timestamp with time zone,
  CONSTRAINT "field_visit_pdf_cache_case_id_fk"
    FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE CASCADE
);
