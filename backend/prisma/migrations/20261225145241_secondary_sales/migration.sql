-- CreateTable
CREATE TABLE "SecondarySale" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "stockistId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPricePaise" INTEGER NOT NULL,
    "totalPaise" INTEGER NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecondarySale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SecondarySale_companyId_month_idx" ON "SecondarySale"("companyId", "month");

-- CreateIndex
CREATE INDEX "SecondarySale_stockistId_month_idx" ON "SecondarySale"("stockistId", "month");

-- CreateIndex
CREATE INDEX "SecondarySale_productId_month_idx" ON "SecondarySale"("productId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "SecondarySale_companyId_stockistId_productId_month_key" ON "SecondarySale"("companyId", "stockistId", "productId", "month");

-- AddForeignKey
ALTER TABLE "SecondarySale" ADD CONSTRAINT "SecondarySale_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecondarySale" ADD CONSTRAINT "SecondarySale_stockistId_fkey" FOREIGN KEY ("stockistId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecondarySale" ADD CONSTRAINT "SecondarySale_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
