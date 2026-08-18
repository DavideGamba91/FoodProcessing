import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { StockLoadForm } from "./stock-load-form";

export default async function StockLoadPage() {
  await requirePermission("SALES_STOCK", "WRITE");

  const products = await prisma.product.findMany({
    where: { active: true },
    select: { id: true, name: true, unit: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Load Stock</h1>
      <StockLoadForm products={products} />
    </div>
  );
}
