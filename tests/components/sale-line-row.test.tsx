// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SaleLineRow } from "@/app/(app)/sales/new/sale-line-row";
import type { SaleFormProduct } from "@/app/(app)/sales/new/new-sale-form";

const products: SaleFormProduct[] = [
  {
    id: "prod-1",
    name: "Scamorza",
    unit: "KG",
    wholesalePriceMinor: 450000,
    retailPriceMinor: 520000,
    wholesaleMinQtyMilli: null,
    stockMilli: 40500,
  },
];

const noop = () => {};

describe("SaleLineRow — product field must actually submit", () => {
  it("names the product <select> so its value reaches FormData on submit", () => {
    // Regression test: the product <select> was fully controlled (value +
    // onChange) but had no `name` attribute, so the browser never included
    // it in the form's FormData on submit. The server action read an empty
    // string and reported "Product is required" even when a product had
    // been correctly selected in the UI.
    render(
      <SaleLineRow
        index={0}
        line={{ productId: "prod-1", quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }}
        products={products}
        customerType="RETAIL_B2C"
        calc={undefined}
        fieldErrors={{}}
        onProductChange={noop}
        onQuantityChange={noop}
        onDiscountChange={noop}
      />,
    );

    const select = screen.getByLabelText("Product") as HTMLSelectElement;
    expect(select.name).toBe("lines.0.productId");
    expect(select.value).toBe("prod-1");
  });

  it("reflects the selected product's id as the select's value for any line index", () => {
    render(
      <SaleLineRow
        index={3}
        line={{ productId: "prod-1", quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }}
        products={products}
        customerType="WHOLESALE_B2B"
        calc={undefined}
        fieldErrors={{}}
        onProductChange={vi.fn()}
        onQuantityChange={noop}
        onDiscountChange={noop}
      />,
    );

    const select = screen.getByLabelText("Product") as HTMLSelectElement;
    expect(select.name).toBe("lines.3.productId");
  });
});

describe("SaleLineRow — wholesale minimum order quantity warning", () => {
  const productsWithMin: SaleFormProduct[] = [
    {
      id: "prod-1",
      name: "Scamorza",
      unit: "KG",
      wholesalePriceMinor: 450000,
      retailPriceMinor: 520000,
      wholesaleMinQtyMilli: 25000, // 25 kg
      stockMilli: 40500,
    },
  ];

  it("warns when a wholesale line is below the product's minimum", () => {
    render(
      <SaleLineRow
        index={0}
        line={{ productId: "prod-1", quantity: "5.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }}
        products={productsWithMin}
        customerType="WHOLESALE_B2B"
        calc={undefined}
        fieldErrors={{}}
        onProductChange={noop}
        onQuantityChange={noop}
        onDiscountChange={noop}
      />,
    );

    expect(screen.getByText(/Below the minimum wholesale order for Scamorza/)).toBeInTheDocument();
  });

  it("does not warn when the same quantity is a retail sale", () => {
    render(
      <SaleLineRow
        index={0}
        line={{ productId: "prod-1", quantity: "5.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }}
        products={productsWithMin}
        customerType="RETAIL_B2C"
        calc={undefined}
        fieldErrors={{}}
        onProductChange={noop}
        onQuantityChange={noop}
        onDiscountChange={noop}
      />,
    );

    expect(screen.queryByText(/Below the minimum wholesale order/)).not.toBeInTheDocument();
  });

  it("does not warn once the quantity meets the minimum", () => {
    render(
      <SaleLineRow
        index={0}
        line={{ productId: "prod-1", quantity: "25.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }}
        products={productsWithMin}
        customerType="WHOLESALE_B2B"
        calc={undefined}
        fieldErrors={{}}
        onProductChange={noop}
        onQuantityChange={noop}
        onDiscountChange={noop}
      />,
    );

    expect(screen.queryByText(/Below the minimum wholesale order/)).not.toBeInTheDocument();
  });
});
