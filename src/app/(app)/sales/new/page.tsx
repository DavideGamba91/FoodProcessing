import { requirePermission } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { toDateInputValue } from "@/lib/format/date";
import { NewSaleForm, type SaleFormProduct, type SaleFormCustomer } from "./new-sale-form";

/**
 * Loads products (both prices), customers and stock in one pass and passes
 * them as props, already converted to minor/milli units. The form below
 * needs zero API calls to be interactive — no product search, no price
 * lookup, no stock check endpoint — which is what keeps the whole
 * operation to a single round trip (the NFR).
 */
export default async function NewSalePage() {
  await requirePermission("SALES_STOCK", "WRITE");

  const [products, customers] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      include: { prices: true, stock: true },
      orderBy: { name: "asc" },
    }),
    prisma.customer.findMany({ orderBy: { name: "asc" } }),
  ]);

  const formProducts: SaleFormProduct[] = products.map((p) => {
    const wholesale = p.prices.find((pr) => pr.customerType === "WHOLESALE_B2B");
    const retail = p.prices.find((pr) => pr.customerType === "RETAIL_B2C");
    return {
      id: p.id,
      name: p.name,
      unit: p.unit,
      wholesalePriceMinor: wholesale ? Math.round(Number(wholesale.price) * 100) : null,
      retailPriceMinor: retail ? Math.round(Number(retail.price) * 100) : null,
      wholesaleMinQtyMilli:
        wholesale?.minQuantity != null ? Math.round(Number(wholesale.minQuantity) * 1000) : null,
      stockMilli: p.stock ? Math.round(Number(p.stock.currentQuantity) * 1000) : 0,
    };
  });

  const formCustomers: SaleFormCustomer[] = customers.map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">New Sale</h1>
      <NewSaleForm products={formProducts} customers={formCustomers} today={toDateInputValue(new Date())} />
    </div>
  );
}
