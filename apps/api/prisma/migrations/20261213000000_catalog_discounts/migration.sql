CREATE TABLE "Discount" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "kind" "SaleDiscountKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    CHECK ("value" > 0 AND ("kind" <> 'PERCENT' OR "value" < 10000)),
    CHECK ("startsAt" < "endsAt")
);

ALTER TABLE "Product" ADD COLUMN "discountId" TEXT
    REFERENCES "Discount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Product_discountId_idx" ON "Product"("discountId");
ALTER TABLE "QuoteLine" ADD COLUMN "originalPrice" INTEGER;
