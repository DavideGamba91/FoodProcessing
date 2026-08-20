import { notFound } from "next/navigation";
import { requireAction } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { toDateInputValue } from "@/lib/format/date";
import { NewSaleForm, type SaleFormProduct, type SaleFormCustomer } from "../../new/new-sale-form";
import { updateSaleAction } from "../../new/actions";

/**
 * Requested extension beyond the SDD: an authorized role may edit an
 * existing sale. Reuses NewSaleForm (see its module comment) with the
 * sale's current values as the starting draft and updateSaleAction bound
 * to this sale's id.
 *
 * RF-03 is unaffected: unitPriceApplied is re-copied from the *current*
 * list price on save (updateSale() in src/server/sales.ts), the same as a
 * fresh sale — editing is a new decision about what this sale should
 * record, not a correction of a frozen historical price.
 */
export default async function EditSalePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAction("SALES_STOCK", "UPDATE");
  const { id } = await params;

  const [sale, products, customers] = await Promise.all([
    prisma.sale.findUnique({ where: { id }, include: { lines: true } }),
    prisma.product.findMany({
      where: { active: true },
      include: { prices: true, stock: true },
      orderBy: { name: "asc" },
    }),
    prisma.customer.findMany({ orderBy: { name: "asc" } }),
  ]);

  if (!sale) {
    notFound();
  }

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

  const boundAction = updateSaleAction.bind(null, sale.id);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Edit Sale #{sale.id}</h1>
      <NewSaleForm
        products={formProducts}
        customers={formCustomers}
        today={toDateInputValue(new Date())}
        action={boundAction}
        submitLabel="Save changes"
        pendingLabel="Saving…"
        initialValues={{
          customerType: sale.customerType,
          customerId: sale.customerId ?? "",
          invoiceNumber: sale.invoiceNumber ?? "",
          saleDate: toDateInputValue(sale.saleDate),
          lines: sale.lines.map((l) => ({
            productId: l.productId,
            quantity: Number(l.quantity).toString(),
            lineDiscountType: l.lineDiscountType,
            lineDiscountValue:
              l.lineDiscountType === "PERCENTAGE"
                ? Number(l.lineDiscountValue).toString()
                : Math.round(Number(l.lineDiscountValue) * 100).toString(),
          })),
          totalDiscountType: sale.totalDiscountType,
          totalDiscountValue:
            sale.totalDiscountType === "PERCENTAGE"
              ? Number(sale.totalDiscountValue).toString()
              : Math.round(Number(sale.totalDiscountValue) * 100).toString(),
        }}
      />
    </div>
  );
}
