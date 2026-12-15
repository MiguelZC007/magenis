ALTER TABLE "AnalyticsVisitorDay"
    ADD COLUMN "traffic" TEXT NOT NULL DEFAULT 'unknown',
    ADD COLUMN "source" TEXT NOT NULL DEFAULT 'unknown',
    ADD COLUMN "review" TEXT;
