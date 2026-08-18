import { requirePermission } from "@/lib/auth/guard";
import { NewProductForm } from "./new-product-form";

export default async function NewProductPage() {
  await requirePermission("PRICE_LIST", "WRITE");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">New Product</h1>
      <NewProductForm />
    </div>
  );
}
