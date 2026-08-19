-- AlterTable
ALTER TABLE "ListPrice" ADD COLUMN     "minQuantity" DECIMAL(12,3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3);
