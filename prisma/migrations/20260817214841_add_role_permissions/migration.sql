-- CreateEnum
CREATE TYPE "PermissionSection" AS ENUM ('PRICE_LIST', 'SALES_STOCK', 'EXPENSES', 'EXPENSE_CATEGORIES', 'STATISTICS', 'AUDIT_LOG', 'USERS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'EXPENSE_DELETE';
ALTER TYPE "AuditAction" ADD VALUE 'PERMISSION_MANAGEMENT';

-- CreateTable
CREATE TABLE "RolePermission" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "section" "PermissionSection" NOT NULL,
    "canCreate" BOOLEAN NOT NULL DEFAULT false,
    "canRead" BOOLEAN NOT NULL DEFAULT false,
    "canUpdate" BOOLEAN NOT NULL DEFAULT false,
    "canDelete" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RolePermission_role_section_key" ON "RolePermission"("role", "section");
