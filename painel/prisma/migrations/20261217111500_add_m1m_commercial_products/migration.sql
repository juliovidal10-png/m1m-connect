-- CreateEnum
CREATE TYPE "M1MProductProvisioningStatus" AS ENUM ('PENDING', 'PROVISIONING', 'READY', 'ERROR');

-- CreateTable
CREATE TABLE "m1m_products" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "m1m_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m1m_company_products" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "provisioningStatus" "M1MProductProvisioningStatus" NOT NULL DEFAULT 'PENDING',
    "provisionedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "m1m_company_products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "m1m_products_code_key"
ON "m1m_products"("code");

-- CreateIndex
CREATE UNIQUE INDEX "m1m_company_products_companyId_productId_key"
ON "m1m_company_products"("companyId", "productId");

-- CreateIndex
CREATE INDEX "m1m_company_products_companyId_idx"
ON "m1m_company_products"("companyId");

-- CreateIndex
CREATE INDEX "m1m_company_products_productId_idx"
ON "m1m_company_products"("productId");

-- CreateIndex
CREATE INDEX "m1m_company_products_provisioningStatus_idx"
ON "m1m_company_products"("provisioningStatus");

-- AddForeignKey
ALTER TABLE "m1m_company_products"
ADD CONSTRAINT "m1m_company_products_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "m1m_companies"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "m1m_company_products"
ADD CONSTRAINT "m1m_company_products_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "m1m_products"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;