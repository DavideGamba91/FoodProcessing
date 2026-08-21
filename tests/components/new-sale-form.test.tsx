// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewSaleForm, type SaleFormProduct } from "@/app/(app)/sales/new/new-sale-form";

const products: SaleFormProduct[] = [
  {
    id: "prod-1",
    name: "Scamorza",
    unit: "KG",
    wholesalePriceMinor: 450000, // MWK 4,500.00
    retailPriceMinor: 520000,
    wholesaleMinQtyMilli: null,
    stockMilli: 40500,
  },
];

describe("NewSaleForm — live preview, fixed-amount discount (regression)", () => {
  it("deducts exactly what was typed for a line's fixed-amount discount", async () => {
    const user = userEvent.setup();
    render(
      <NewSaleForm products={products} customers={[]} today="2026-08-21" />,
    );

    await user.selectOptions(screen.getByLabelText("Product"), "prod-1");
    await user.clear(screen.getByLabelText("Quantity"));
    await user.type(screen.getByLabelText("Quantity"), "1");

    // Switch the line discount to fixed MWK amount and type "1".
    await user.click(document.getElementById("lines.0-discount-type")!.parentElement!.querySelector('button[aria-pressed="false"]')!);
    const discountInput = document.getElementById("lines.0-discount-value") as HTMLInputElement;
    await user.clear(discountInput);
    await user.type(discountInput, "1");

    // Gross is MWK 4,500.00; a MWK 1.00 discount must leave MWK 4,499.00 —
    // not MWK 4,400.00 (100x under-discount bug). Line net and sale total
    // both show 4,499.00 here (single line, no total discount).
    expect(screen.getAllByText("4,499.00").length).toBeGreaterThan(0);
  });

  it("deducts exactly what was typed for the sale's total fixed-amount discount", async () => {
    const user = userEvent.setup();
    render(
      <NewSaleForm products={products} customers={[]} today="2026-08-21" />,
    );

    await user.selectOptions(screen.getByLabelText("Product"), "prod-1");
    await user.clear(screen.getByLabelText("Quantity"));
    await user.type(screen.getByLabelText("Quantity"), "1");

    await user.click(document.getElementById("total-discount-type")!.parentElement!.querySelector('button[aria-pressed="false"]')!);
    const totalDiscountInput = document.getElementById("total-discount-value") as HTMLInputElement;
    await user.clear(totalDiscountInput);
    await user.type(totalDiscountInput, "10");

    // Subtotal MWK 4,500.00 minus a MWK 10.00 total discount = MWK 4,490.00.
    expect(screen.getByText("4,490.00")).toBeInTheDocument();
  });
});
