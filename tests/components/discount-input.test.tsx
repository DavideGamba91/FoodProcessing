// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DiscountInput } from "@/components/ui/discount-input";

describe("DiscountInput — RF-05/RF-06 type toggle", () => {
  it("resets the value to 0 when switching from PERCENTAGE to FIXED_AMOUNT", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DiscountInput
        idPrefix="line-0"
        namePrefix="lineDiscount"
        type="PERCENTAGE"
        value={10}
        onChange={onChange}
        maxFixedMinor={100000}
      />,
    );

    await user.click(screen.getByRole("button", { name: "MWK" }));

    // "10" meaning 10% must never silently become MWK 10 — it must be reset.
    expect(onChange).toHaveBeenCalledWith("FIXED_AMOUNT", 0);
  });

  it("resets the value to 0 when switching from FIXED_AMOUNT to PERCENTAGE", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DiscountInput
        idPrefix="line-0"
        namePrefix="lineDiscount"
        type="FIXED_AMOUNT"
        value={5000}
        onChange={onChange}
        maxFixedMinor={100000}
      />,
    );

    await user.click(screen.getByRole("button", { name: "%" }));

    expect(onChange).toHaveBeenCalledWith("PERCENTAGE", 0);
  });

  it("shows the 0-100% hint in percentage mode", () => {
    render(
      <DiscountInput
        idPrefix="line-0"
        namePrefix="lineDiscount"
        type="PERCENTAGE"
        value={10}
        onChange={vi.fn()}
        maxFixedMinor={100000}
      />,
    );
    expect(screen.getByText("0-100%")).toBeInTheDocument();
  });

  it("shows the ceiling as a hint in fixed-amount mode", () => {
    render(
      <DiscountInput
        idPrefix="line-0"
        namePrefix="lineDiscount"
        type="FIXED_AMOUNT"
        value={5000}
        onChange={vi.fn()}
        maxFixedMinor={100000}
      />,
    );
    expect(screen.getByText(/Max 1,000\.00 MWK/)).toBeInTheDocument();
  });

  it("marks the active type button with aria-pressed", () => {
    render(
      <DiscountInput
        idPrefix="line-0"
        namePrefix="lineDiscount"
        type="PERCENTAGE"
        value={10}
        onChange={vi.fn()}
        maxFixedMinor={100000}
      />,
    );
    expect(screen.getByRole("button", { name: "%" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "MWK" })).toHaveAttribute("aria-pressed", "false");
  });

  it("submits the discount type via a hidden input", () => {
    render(
      <DiscountInput
        idPrefix="line-0"
        namePrefix="lineDiscount"
        type="PERCENTAGE"
        value={10}
        onChange={vi.fn()}
        maxFixedMinor={100000}
      />,
    );
    const hidden = document.querySelector('input[name="lineDiscountType"]') as HTMLInputElement;
    expect(hidden.value).toBe("PERCENTAGE");
  });
});
