-- Enforce Rule 9: at most one active non-correction WorkDay per (khataId, workDate)
CREATE UNIQUE INDEX IF NOT EXISTS "WorkDay_active_khata_date_unique"
ON "WorkDay" ("khataId", "workDate")
WHERE "isCorrection" = false AND "status" NOT IN ('CANCELLED', 'REJECTED');
