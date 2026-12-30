-- AlterTable
ALTER TABLE "m1m_company_products" ADD COLUMN     "operationalInstanceId" TEXT,
ADD COLUMN     "operationalUrl" TEXT,
ADD COLUMN     "provisioningRequestId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "m1m_company_products_operationalInstanceId_key" ON "m1m_company_products"("operationalInstanceId");

-- CreateIndex
CREATE UNIQUE INDEX "m1m_company_products_operationalUrl_key" ON "m1m_company_products"("operationalUrl");

-- CreateIndex
CREATE UNIQUE INDEX "m1m_company_products_provisioningRequestId_key" ON "m1m_company_products"("provisioningRequestId");

