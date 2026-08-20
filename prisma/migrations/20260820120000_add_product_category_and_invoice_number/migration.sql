-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'PRODUCT_CATEGORY_MANAGEMENT';

-- CreateTable
CREATE TABLE "ProductCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductCategory_name_key" ON "ProductCategory"("name");

-- Seed a default category so existing Product rows have somewhere to land
-- before categoryId is made NOT NULL below. Fixed id so this migration is
-- idempotent-in-intent and reproducible across environments.
INSERT INTO "ProductCategory" ("id", "name", "active")
VALUES ('cat0uncategorized00000000', 'Uncategorized', true);

-- AlterTable: add nullable first, backfill, then enforce NOT NULL — the
-- table already has rows (seed data, existing deployments), so a
-- straight-to-NOT-NULL column add would fail.
ALTER TABLE "Product" ADD COLUMN "categoryId" TEXT;

UPDATE "Product" SET "categoryId" = 'cat0uncategorized00000000' WHERE "categoryId" IS NULL;

ALTER TABLE "Product" ALTER COLUMN "categoryId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN "invoiceNumber" VARCHAR(30);
