import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { NewProductForm } from "./new-product-form";

export default async function NewProductPage() {
  await requirePermission("PRICE_LIST", "WRITE");

  const categories = await prisma.productCategory.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">New Product</h1>
      <NewProductForm categories={categories} />
    </div>
  );
}
