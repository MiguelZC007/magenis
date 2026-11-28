-- AlterTable
ALTER TABLE "StockAdjustment" ADD COLUMN     "origins" JSONB;

-- CreateTable
CREATE TABLE "StockLot" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "purchaseDate" DATE NOT NULL,
    "cost" INTEGER NOT NULL,

    CONSTRAINT "StockLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockLotLine" (
    "id" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "received" INTEGER NOT NULL,
    "remaining" INTEGER NOT NULL,
    "linked" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StockLotLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockReceiptChange" (
    "id" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "operation" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockReceiptChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleStockAllocation" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "lotLineId" TEXT,
    "quantity" INTEGER NOT NULL,
    "unitCost" INTEGER,

    CONSTRAINT "SaleStockAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatingExpense" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "concept" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "lotId" TEXT,
    "voided" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "OperatingExpense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StockLot_number_key" ON "StockLot"("number");

-- CreateIndex
CREATE INDEX "StockLot_purchaseDate_number_idx" ON "StockLot"("purchaseDate", "number");

-- CreateIndex
CREATE INDEX "StockLotLine_productId_remaining_idx" ON "StockLotLine"("productId", "remaining");

-- CreateIndex
CREATE UNIQUE INDEX "StockLotLine_lotId_productId_key" ON "StockLotLine"("lotId", "productId");

-- CreateIndex
CREATE INDEX "SaleStockAllocation_saleId_productId_idx" ON "SaleStockAllocation"("saleId", "productId");

-- CreateIndex
CREATE INDEX "SaleStockAllocation_lotLineId_idx" ON "SaleStockAllocation"("lotLineId");

-- CreateIndex
CREATE INDEX "OperatingExpense_voided_date_idx" ON "OperatingExpense"("voided", "date");

-- CreateIndex
CREATE INDEX "OperatingExpense_lotId_idx" ON "OperatingExpense"("lotId");

-- CreateIndex
CREATE INDEX "Sale_cancelled_createdAt_idx" ON "Sale"("cancelled", "createdAt");

-- AddForeignKey
ALTER TABLE "StockLotLine" ADD CONSTRAINT "StockLotLine_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLotLine" ADD CONSTRAINT "StockLotLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReceiptChange" ADD CONSTRAINT "StockReceiptChange_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "StockLotLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleStockAllocation" ADD CONSTRAINT "SaleStockAllocation_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleStockAllocation" ADD CONSTRAINT "SaleStockAllocation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleStockAllocation" ADD CONSTRAINT "SaleStockAllocation_lotLineId_fkey" FOREIGN KEY ("lotLineId") REFERENCES "StockLotLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingExpense" ADD CONSTRAINT "OperatingExpense_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_cost_nonnegative" CHECK ("cost" >= 0);
ALTER TABLE "StockLotLine" ADD CONSTRAINT "StockLotLine_valid_counts" CHECK ("remaining" >= 0 AND "remaining" <= "received");
ALTER TABLE "SaleStockAllocation" ADD CONSTRAINT "SaleStockAllocation_positive_quantity" CHECK ("quantity" > 0);
ALTER TABLE "OperatingExpense" ADD CONSTRAINT "OperatingExpense_positive_amount" CHECK ("amount" > 0);
