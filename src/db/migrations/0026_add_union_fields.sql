ALTER TABLE "maker_valuations" ADD COLUMN IF NOT EXISTS "other_amount" numeric(12, 2);
ALTER TABLE "maker_valuations" ADD COLUMN IF NOT EXISTS "residential_or_commercial_purpose" varchar(255);
