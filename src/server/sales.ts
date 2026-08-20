import "server-only";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { calculateSale, type CalcSaleInput, type CalcSaleResult } from "@/lib/sales/calc";
import { validateQuantity, formatQuantity } from "@/lib/validation/quantity";
import { parseIsoDateStrict } from "@/lib/format/date";
import type { CreateSaleInput } from "@/lib/sales/schema";
import { parseMoneyInput } from "@/lib/format/money";
import { addFieldError, emptyFieldErrors, hasErrors, type FieldErrors } from "@/lib/errors";
import type { CurrentUser } from "@/lib/auth/guard";

export type CreateSaleResult =
  | { status: "ok"; saleId: string }
  | ({ status: "error" } & FieldErrors);

/** Everything needed to persist one line, once it has fully validated. */
interface ValidatedLine {
  productId: string;
  quantityMilli: number;
  unitPriceMinor: number;
  discountType: "PERCENTAGE" | "FIXED_AMOUNT";
  discountValue: number;
}

interface ValidatedSale {
  saleDate: Date;
  lines: ValidatedLine[];
  totalDiscountType: "PERCENTAGE" | "FIXED_AMOUNT";
  totalDiscountValue: number;
  calc: CalcSaleResult;
}

/**
 * Shared by createSale() and updateSale(): everything that does NOT need a
 * fresh stock read (shape, line count, calendar date, customer presence,
 * quantity/unit coherence, list-price existence, the discount cascade's own
 * legality). Every failure is accumulated (RF-12), never short-circuited on
 * the first one. Returns null when validation failed — the caller reads
 * `errors` for what to report; nothing is touched in either case, since
 * this function makes no writes.
 */
async function validateSaleInput(
  input: CreateSaleInput,
  errors: FieldErrors,
): Promise<ValidatedSale | null> {
  // RF-09/RF-14: a B2B sale needs a customer; a Retail sale needs none.
  if (input.customerType === "WHOLESALE_B2B" && !input.customerId) {
    addFieldError(errors, "customerId", "Customer is required for a wholesale sale");
  } else if (input.customerType === "WHOLESALE_B2B" && input.customerId) {
    const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) {
      addFieldError(errors, "customerId", "Selected customer was not found");
    }
  }

  // Requested extension: a B2B sale needs an invoice number; a Retail sale
  // needs none — same required-only-for-wholesale shape as customerId above.
  if (input.customerType === "WHOLESALE_B2B" && !input.invoiceNumber) {
    addFieldError(errors, "invoiceNumber", "Invoice number is required for a wholesale sale");
  }

  // RF-10: reject non-calendar dates (31/02, etc.).
  const saleDate = parseIsoDateStrict(input.saleDate);
  if (!saleDate) {
    addFieldError(errors, "saleDate", "Enter a valid calendar date");
  }

  const productIds = [...new Set(input.lines.map((l) => l.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, active: true },
    include: { prices: true },
  });
  const productById = new Map(products.map((p) => [p.id, p]));

  // Per-line validation: product existence, list price for this customer
  // type (RF-12), quantity/unit coherence (RF-08). Each line that fully
  // validates produces one ValidatedLine; a line with any problem produces
  // null and its error is recorded above. The discount cascade itself
  // (RF-05/06) is checked afterward, only over the lines that got this far.
  const validatedLines: (ValidatedLine | null)[] = input.lines.map((line, index) => {
    const fieldPrefix = `lines.${index}`;
    const product = productById.get(line.productId);

    if (!product) {
      addFieldError(errors, `${fieldPrefix}.productId`, "Selected product was not found");
      return null;
    }

    const listPrice = product.prices.find((p) => p.customerType === input.customerType);
    if (!listPrice) {
      addFieldError(
        errors,
        `${fieldPrefix}.productId`,
        `No ${input.customerType === "WHOLESALE_B2B" ? "wholesale" : "retail"} price is defined for ${product.name}`,
      );
      return null;
    }

    const quantityResult = validateQuantity(line.quantity, product.unit);
    if (!quantityResult.valid) {
      addFieldError(
        errors,
        `${fieldPrefix}.quantity`,
        quantityErrorMessage(quantityResult.error!, product.unit),
      );
      return null;
    }

    // Requested extension beyond the SDD: a wholesale/B2B sale line must
    // meet the product's minimum order quantity, if one is set. Re-checked
    // on every save (create and edit alike) rather than only for lines the
    // caller "changed" — updateSale() already replaces every line on every
    // edit (see its module comment), so there is no per-line dirty state to
    // key off in the first place. Retail sales and products with no minimum
    // set (null) skip this entirely.
    if (input.customerType === "WHOLESALE_B2B" && listPrice.minQuantity !== null) {
      const minMilli = Math.round(Number(listPrice.minQuantity) * 1000);
      if (quantityResult.milliUnits! < minMilli) {
        addFieldError(
          errors,
          `${fieldPrefix}.quantity`,
          `Minimum wholesale order for ${product.name} is ${formatQuantity(minMilli, product.unit)}`,
        );
        return null;
      }
    }

    const discountValue = parseDiscountValue(line.lineDiscountType, line.lineDiscountValue);
    if (discountValue === null) {
      addFieldError(errors, `${fieldPrefix}.lineDiscountValue`, "Enter a valid discount value");
      return null;
    }

    return {
      productId: product.id,
      quantityMilli: quantityResult.milliUnits!,
      unitPriceMinor: Math.round(Number(listPrice.price) * 100),
      discountType: line.lineDiscountType,
      discountValue,
    };
  });

  const totalDiscountValue = parseDiscountValue(input.totalDiscountType, input.totalDiscountValue);
  if (totalDiscountValue === null) {
    addFieldError(errors, "totalDiscountValue", "Enter a valid discount value");
  }

  // Only run the cascade once every line parsed cleanly — running it over a
  // partially-invalid line set would produce misleading secondary errors
  // (e.g. "discount exceeds line total" for a line whose price is unknown).
  const allLinesValid = validatedLines.every((l): l is ValidatedLine => l !== null);
  if (!allLinesValid || totalDiscountValue === null) {
    return null;
  }

  const calcInput: CalcSaleInput["lines"] = validatedLines.map((l) => ({
    unitPriceMinor: l.unitPriceMinor,
    quantityMilli: l.quantityMilli,
    discount: { type: l.discountType, value: l.discountValue },
  }));
  const calc = calculateSale({
    lines: calcInput,
    totalDiscount: { type: input.totalDiscountType, value: totalDiscountValue },
  });
  calc.errors.forEach((error) => {
    if ("lineIndex" in error) {
      addFieldError(errors, `lines.${error.lineIndex}.lineDiscountValue`, describeCalcError(error.kind));
    } else {
      addFieldError(errors, "totalDiscountValue", describeCalcError(error.kind));
    }
  });

  // hasErrors() above is true if saleDate failed to parse (its failure path
  // always calls addFieldError first), so reaching here guarantees saleDate
  // is non-null — TypeScript can't see that correlation across the two
  // independent checks, so it is asserted explicitly.
  if (hasErrors(errors) || !saleDate) {
    return null;
  }

  return {
    saleDate,
    lines: validatedLines,
    totalDiscountType: input.totalDiscountType,
    totalDiscountValue,
    calc,
  };
}

/**
 * RF-04 through RF-12, RF-15 through RF-18, RF-25.
 *
 * Validates via validateSaleInput() first (nothing touched if any check
 * fails), then opens ONE prisma.$transaction that re-reads stock and
 * re-verifies sufficiency *inside* the transaction (RF-11's "verifica
 * sincrona nell'ambito della stessa transazione"), writes the sale, its
 * lines, the stock movements and the stock decrement, and the audit entry,
 * all atomically (RF-25).
 *
 * Default READ COMMITTED is sufficient here: the SDD explicitly confirms no
 * distributed locking is required at this transaction volume, and the
 * re-read inside the transaction is exactly the synchronous check it asks
 * for.
 */
export async function createSale(
  user: CurrentUser,
  input: CreateSaleInput,
): Promise<CreateSaleResult> {
  const errors = emptyFieldErrors();
  const validated = await validateSaleInput(input, errors);
  if (!validated) {
    return { status: "error", ...errors };
  }

  const saleId = await prisma.$transaction(async (tx) => {
    // RF-11: re-verify stock INSIDE the transaction, not from an earlier
    // read — that earlier read would already be stale. Equality
    // (quantity === stock) is allowed, leaving stock at exactly 0.
    const neededByProduct = sumQuantitiesByProduct(validated.lines);
    await assertStockSufficient(tx, neededByProduct);

    const sale = await tx.sale.create({
      data: {
        customerId: input.customerType === "WHOLESALE_B2B" ? (input.customerId ?? null) : null,
        customerType: input.customerType,
        invoiceNumber: input.customerType === "WHOLESALE_B2B" ? (input.invoiceNumber ?? null) : null,
        saleDate: validated.saleDate,
        totalDiscountType: validated.totalDiscountType,
        totalDiscountValue: discountValueToDecimal(validated.totalDiscountType, validated.totalDiscountValue),
        netTotal: (validated.calc.netTotalMinor / 100).toFixed(2),
        userId: user.id,
      },
    });

    await createLinesAndUnloadStock(tx, sale.id, validated, user.id);

    await writeAudit(tx, {
      userId: user.id,
      action: "SALE_REGISTER",
      entityRef: `Sale #${sale.id}`,
    });

    return sale.id;
  });

  return { status: "ok", saleId };
}

export type UpdateSaleResult =
  | { status: "ok" }
  | ({ status: "error" } & FieldErrors)
  | { status: "not_found" };

/**
 * Requested extension beyond the SDD: an authorized role may edit an
 * existing sale's customer, date, lines and discounts. RF-03's price
 * historicisation is untouched — unitPriceApplied is re-copied from the
 * *current* list price at edit time, same as a fresh sale would, rather
 * than preserved from the original sale (an edit is a new decision about
 * what this sale should record, not a correction of a typo in a frozen
 * historical price).
 *
 * The one thing an edit changes that a fresh sale doesn't: stock was
 * already decremented by the sale's *original* quantities. This restores
 * every original line's quantity back to Stock first (SALE_EDIT_RESTORE
 * movements), re-validates the *new* quantities against that restored
 * baseline (so editing a sale can never bypass RF-11's sufficiency check),
 * then applies the new decrement — all inside one transaction, so a
 * failure at any point leaves stock and the sale exactly as they were
 * before the edit (RF-25).
 */
export async function updateSale(
  user: CurrentUser,
  saleId: string,
  input: CreateSaleInput,
): Promise<UpdateSaleResult> {
  const existing = await prisma.sale.findUnique({ where: { id: saleId }, include: { lines: true } });
  if (!existing) {
    return { status: "not_found" };
  }

  const errors = emptyFieldErrors();
  const validated = await validateSaleInput(input, errors);
  if (!validated) {
    return { status: "error", ...errors };
  }

  const oldQuantitiesByProduct = sumQuantitiesByProduct(
    existing.lines.map((l) => ({ productId: l.productId, quantityMilli: Math.round(Number(l.quantity) * 1000) })),
  );
  const newQuantitiesByProduct = sumQuantitiesByProduct(validated.lines);

  await prisma.$transaction(async (tx) => {
    // Restore the sale's original stock impact first, so the sufficiency
    // check below runs against the true available quantity — not the
    // quantity as it stood while this sale's old decrement was still applied.
    for (const [productId, oldMilli] of oldQuantitiesByProduct) {
      await tx.stock.update({
        where: { productId },
        data: { currentQuantity: { increment: (oldMilli / 1000).toFixed(3) } },
      });
      await tx.stockMovement.create({
        data: {
          productId,
          type: "SALE_EDIT_RESTORE",
          quantity: (oldMilli / 1000).toFixed(3),
          saleId: existing.id,
          userId: user.id,
        },
      });
    }

    await assertStockSufficient(tx, newQuantitiesByProduct);

    await tx.saleLine.deleteMany({ where: { saleId: existing.id } });
    await tx.stockMovement.deleteMany({ where: { saleId: existing.id, type: "SALE_UNLOAD" } });

    await tx.sale.update({
      where: { id: existing.id },
      data: {
        customerId: input.customerType === "WHOLESALE_B2B" ? (input.customerId ?? null) : null,
        customerType: input.customerType,
        invoiceNumber: input.customerType === "WHOLESALE_B2B" ? (input.invoiceNumber ?? null) : null,
        saleDate: validated.saleDate,
        totalDiscountType: validated.totalDiscountType,
        totalDiscountValue: discountValueToDecimal(validated.totalDiscountType, validated.totalDiscountValue),
        netTotal: (validated.calc.netTotalMinor / 100).toFixed(2),
      },
    });

    await createLinesAndUnloadStock(tx, existing.id, validated, user.id);

    await writeAudit(tx, {
      userId: user.id,
      action: "SALE_EDIT",
      entityRef: `Sale #${existing.id}`,
    });
  });

  return { status: "ok" };
}

export type DeleteSaleResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Requested extension beyond the SDD: an authorized role may delete a
 * sale outright. Restores every line's quantity back to Stock (reversing
 * the original decrement), cascade-deletes the SaleLine rows, deletes the
 * Sale, and writes one audit entry — all in one transaction.
 */
export async function deleteSale(user: CurrentUser, saleId: string): Promise<DeleteSaleResult> {
  const existing = await prisma.sale.findUnique({ where: { id: saleId }, include: { lines: true } });
  if (!existing) {
    return { status: "error", message: "Sale not found" };
  }

  await prisma.$transaction(async (tx) => {
    for (const line of existing.lines) {
      await tx.stock.update({
        where: { productId: line.productId },
        data: { currentQuantity: { increment: line.quantity } },
      });
    }
    // SaleLine cascade-deletes with Sale; StockMovement restrict-FKs to
    // Sale, so its rows referencing this sale must go first.
    await tx.stockMovement.deleteMany({ where: { saleId: existing.id } });
    await tx.sale.delete({ where: { id: existing.id } });
    await writeAudit(tx, {
      userId: user.id,
      action: "SALE_DELETE",
      entityRef: `Sale #${existing.id}`,
    });
  });

  return { status: "ok" };
}

export class InsufficientStockError extends Error {}

type TxClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

function sumQuantitiesByProduct(
  lines: Array<{ productId: string; quantityMilli: number }>,
): Map<string, number> {
  const result = new Map<string, number>();
  for (const line of lines) {
    result.set(line.productId, (result.get(line.productId) ?? 0) + line.quantityMilli);
  }
  return result;
}

/** RF-11: throws InsufficientStockError if any product's needed quantity exceeds what tx currently sees. */
async function assertStockSufficient(tx: TxClient, neededByProduct: Map<string, number>): Promise<void> {
  const stockRows = await tx.stock.findMany({ where: { productId: { in: [...neededByProduct.keys()] } } });
  const stockByProduct = new Map(stockRows.map((s) => [s.productId, s]));
  const products = await tx.product.findMany({ where: { id: { in: [...neededByProduct.keys()] } } });
  const productById = new Map(products.map((p) => [p.id, p]));

  for (const [productId, neededMilli] of neededByProduct) {
    const stock = stockByProduct.get(productId);
    const availableMilli = stock ? Math.round(Number(stock.currentQuantity) * 1000) : 0;
    if (neededMilli > availableMilli) {
      const product = productById.get(productId);
      throw new InsufficientStockError(
        `Insufficient stock for ${product?.name ?? productId}: only ${(availableMilli / 1000).toFixed(3)} ${product?.unit === "KG" ? "kg" : "pc"} available`,
      );
    }
  }
}

/** Creates every SaleLine + one SALE_UNLOAD StockMovement per line, then decrements Stock. Shared by create and update. */
async function createLinesAndUnloadStock(
  tx: TxClient,
  saleId: string,
  validated: ValidatedSale,
  userId: string,
): Promise<void> {
  for (let i = 0; i < validated.lines.length; i++) {
    const line = validated.lines[i]!;
    const calcLine = validated.calc.lines[i]!;

    // RF-03: unitPriceApplied is copied from the list price at this exact
    // moment and never touched again, even if the list price changes later.
    await tx.saleLine.create({
      data: {
        saleId,
        productId: line.productId,
        quantity: (line.quantityMilli / 1000).toFixed(3),
        unitPriceApplied: (line.unitPriceMinor / 100).toFixed(2),
        lineDiscountType: line.discountType,
        lineDiscountValue: discountValueToDecimal(line.discountType, line.discountValue),
        lineTotal: (calcLine.netMinor / 100).toFixed(2),
      },
    });

    await tx.stockMovement.create({
      data: {
        productId: line.productId,
        type: "SALE_UNLOAD",
        quantity: (line.quantityMilli / 1000).toFixed(3),
        saleId,
        userId,
      },
    });
  }

  const neededByProduct = sumQuantitiesByProduct(validated.lines);
  for (const [productId, neededMilli] of neededByProduct) {
    await tx.stock.update({
      where: { productId },
      data: { currentQuantity: { decrement: (neededMilli / 1000).toFixed(3) } },
    });
  }
}

/** A percentage is stored as-is (e.g. 15 for 15%); a fixed amount is minor units and must convert to major units. */
function discountValueToDecimal(type: "PERCENTAGE" | "FIXED_AMOUNT", value: number): string {
  return type === "PERCENTAGE" ? value.toFixed(2) : (value / 100).toFixed(2);
}

/**
 * A percentage is stored as-is (0-100); a fixed amount is minor units. Both
 * come in as raw strings from the form/API — this is the single place that
 * decides how to parse a discount value given its type, mirroring the
 * distinction lib/sales/calc.ts's Discount type encodes.
 */
function parseDiscountValue(type: "PERCENTAGE" | "FIXED_AMOUNT", raw: string): number | null {
  if (type === "PERCENTAGE") {
    const trimmed = raw.trim();
    if (trimmed === "" || !/^\d+(\.\d+)?$/.test(trimmed)) return null;
    return Number(trimmed);
  }
  return parseMoneyInput(raw);
}

function quantityErrorMessage(error: string, unit: "KG" | "PIECE"): string {
  switch (error) {
    case "NOT_A_NUMBER":
      return "Enter a quantity";
    case "NOT_POSITIVE":
      return "Quantity must be greater than zero";
    case "PIECE_MUST_BE_INTEGER":
      return "This product is sold by the piece — enter a whole number";
    case "KG_TOO_MANY_DECIMALS":
      return "This product is sold by weight — enter up to 3 decimal places";
    default:
      return unit === "PIECE" ? "Enter a whole number" : "Enter a valid quantity";
  }
}

function describeCalcError(kind: string): string {
  switch (kind) {
    case "LINE_PERCENTAGE_OUT_OF_RANGE":
    case "TOTAL_PERCENTAGE_OUT_OF_RANGE":
      return "Percentage discount must be between 0 and 100";
    case "LINE_DISCOUNT_EXCEEDS_LINE_TOTAL":
      return "Discount cannot exceed this line's total";
    case "TOTAL_DISCOUNT_EXCEEDS_SUBTOTAL":
      return "Discount cannot exceed the sale's subtotal";
    default:
      return "Invalid discount";
  }
}
