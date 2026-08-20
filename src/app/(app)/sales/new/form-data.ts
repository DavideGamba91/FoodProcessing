import { createSaleSchema, MAX_SALE_LINES } from "@/lib/sales/schema";

/** Shared by createSaleAction and updateSaleAction: turns the submitted FormData into createSaleSchema's shape. */
export function parseSaleFormData(formData: FormData) {
  const lineCount = Number(formData.get("lineCount") ?? "0");
  const lines = Array.from({ length: Math.min(lineCount, MAX_SALE_LINES) }, (_, i) => ({
    productId: String(formData.get(`lines.${i}.productId`) ?? ""),
    quantity: String(formData.get(`lines.${i}.quantity`) ?? ""),
    lineDiscountType: String(formData.get(`lines.${i}.lineDiscountType`) ?? "PERCENTAGE"),
    lineDiscountValue: String(formData.get(`lines.${i}.lineDiscountValue`) ?? "0"),
  }));

  return createSaleSchema.safeParse({
    customerType: formData.get("customerType"),
    customerId: formData.get("customerId") || undefined,
    invoiceNumber: formData.get("invoiceNumber") || undefined,
    saleDate: formData.get("saleDate"),
    lines,
    totalDiscountType: formData.get("totalDiscountType"),
    totalDiscountValue: formData.get("totalDiscountValue"),
  });
}
