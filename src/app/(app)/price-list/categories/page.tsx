import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { CategoryList } from "./category-list";
import { NewCategoryForm } from "./new-category-form";

/** Only the Administrator (via PRICE_LIST write access) may add or deactivate a category. */
export default async function ProductCategoriesPage() {
  await requirePermission("PRICE_LIST", "WRITE");

  const categories = await prisma.productCategory.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-semibold">Product Categories</h1>
      <NewCategoryForm />
      <CategoryList categories={categories} />
    </div>
  );
}
