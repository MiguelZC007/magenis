CREATE TYPE "QuotationSource" AS ENUM ('STOREFRONT', 'MANUAL_SALE');
CREATE TYPE "SaleDiscountKind" AS ENUM ('FIXED', 'PERCENT');

ALTER TABLE "Quotation" ADD COLUMN "source" "QuotationSource" NOT NULL DEFAULT 'STOREFRONT';

ALTER TABLE "QuoteLine"
  ADD COLUMN "discountKind" "SaleDiscountKind",
  ADD COLUMN "discountValue" INTEGER,
  ADD COLUMN "discountAmount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Sale"
  ADD COLUMN "manualRequestId" TEXT,
  ADD COLUMN "discountKind" "SaleDiscountKind",
  ADD COLUMN "discountValue" INTEGER,
  ADD COLUMN "discountAmount" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "Sale_manualRequestId_key" ON "Sale"("manualRequestId");
