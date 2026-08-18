-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'CUSTOMER_DELETE';
ALTER TYPE "AuditAction" ADD VALUE 'SALE_EDIT';
ALTER TYPE "AuditAction" ADD VALUE 'SALE_DELETE';
ALTER TYPE "AuditAction" ADD VALUE 'STOCK_ADJUSTMENT';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MovementType" ADD VALUE 'SALE_EDIT_RESTORE';
ALTER TYPE "MovementType" ADD VALUE 'MANUAL_ADJUSTMENT';
