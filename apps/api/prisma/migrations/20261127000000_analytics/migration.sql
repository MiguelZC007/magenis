CREATE TABLE "AnalyticsSettings" (
    "id" INTEGER NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnalyticsSettings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "AnalyticsSettings" ("id") VALUES (1);

CREATE TABLE "AnalyticsVisitorDay" (
    "day" DATE NOT NULL,
    "visitorId" UUID NOT NULL,
    "device" TEXT NOT NULL,
    "lastSeen" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AnalyticsVisitorDay_pkey" PRIMARY KEY ("day", "visitorId")
);

CREATE TABLE "AnalyticsTab" (
    "visitorId" UUID NOT NULL,
    "tabId" UUID NOT NULL,
    "journeyId" UUID NOT NULL,
    "lastSeen" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AnalyticsTab_pkey" PRIMARY KEY ("visitorId", "tabId")
);

CREATE TABLE "AnalyticsView" (
    "id" UUID NOT NULL,
    "visitorId" UUID NOT NULL,
    "journeyId" UUID NOT NULL,
    "page" TEXT NOT NULL,
    "productId" TEXT,
    "reload" BOOLEAN NOT NULL,
    "viewedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AnalyticsView_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnalyticsVisitorDay_lastSeen_idx" ON "AnalyticsVisitorDay"("lastSeen");
CREATE INDEX "AnalyticsTab_lastSeen_idx" ON "AnalyticsTab"("lastSeen");
CREATE INDEX "AnalyticsView_viewedAt_idx" ON "AnalyticsView"("viewedAt");
