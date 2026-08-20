import { z } from "zod";

/**
 * Shape-level validation for a sale submission, shared between the New Sale
 * client form (pre-submit feedback) and the server action / createSale
 * service (the authoritative gate). Zod's safeParse collects every issue in
 * one pass rather than stopping at the first, which is what RF-12 requires.
 *
 * This schema only checks shape (types, ranges, presence). Everything that
 * needs the database — a list price existing for a product+customerType,
 * stock sufficiency, the discount cascade's own legality — is checked by
 * createSale() in src/server/sales.ts, accumulating into the same error
 * structure rather than a separate early-return path.
 */

const discountTypeSchema = z.enum(["PERCENTAGE", "FIXED_AMOUNT"]);

export const saleLineSchema = z.object({
  productId: z.string().trim().min(1, "Product is required"),
  // Raw string from the form; parsed against the product's unit by
  // validateQuantity() in createSale(), because the integer-vs-3-decimal
  // rule depends on data (the product's unit) the schema alone can't see.
  quantity: z.string().trim().min(1, "Quantity is required"),
  lineDiscountType: discountTypeSchema,
  lineDiscountValue: z.string().trim(),
});

export const MAX_SALE_LINES = 50;

export const createSaleSchema = z.object({
  customerType: z.enum(["WHOLESALE_B2B", "RETAIL_B2C"]),
  // Present only when customerType is WHOLESALE_B2B (RF-09, RF-14).
  customerId: z.string().trim().optional(),
  // Present (and required) only when customerType is WHOLESALE_B2B — same
  // shape as customerId above. The 30-char cap matches Sale.invoiceNumber's
  // @db.VarChar(30).
  invoiceNumber: z
    .string()
    .trim()
    .max(30, "Invoice number must be 30 characters or fewer")
    .optional(),
  // "yyyy-mm-dd" from <input type="date">; calendar-validity is checked by
  // parseIsoDateStrict in createSale(), not here (RF-10).
  saleDate: z.string().trim().min(1, "Date is required"),
  lines: z
    .array(saleLineSchema)
    .min(1, "At least one product line is required")
    .max(MAX_SALE_LINES, `A sale cannot have more than ${MAX_SALE_LINES} lines`),
  totalDiscountType: discountTypeSchema,
  totalDiscountValue: z.string().trim(),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;
