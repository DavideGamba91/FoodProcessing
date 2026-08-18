// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QuantityInput } from "@/components/ui/quantity-input";

describe("QuantityInput — RF-08 unit awareness", () => {
  it("uses step=1 for PIECE", () => {
    render(<QuantityInput id="qty" name="qty" label="Quantity" unit="PIECE" onChangeMilli={vi.fn()} />);
    expect(screen.getByLabelText("Quantity")).toHaveAttribute("step", "1");
  });

  it("uses step=0.001 for KG", () => {
    render(<QuantityInput id="qty" name="qty" label="Quantity" unit="KG" onChangeMilli={vi.fn()} />);
    expect(screen.getByLabelText("Quantity")).toHaveAttribute("step", "0.001");
  });

  it("rejects a decimal PIECE quantity, reporting null", async () => {
    const user = userEvent.setup();
    const onChangeMilli = vi.fn();
    render(<QuantityInput id="qty" name="qty" label="Quantity" unit="PIECE" onChangeMilli={onChangeMilli} />);
    await user.type(screen.getByLabelText("Quantity"), "3.5");
    expect(onChangeMilli).toHaveBeenLastCalledWith(null);
  });

  it("accepts a KG quantity with 3 decimals", async () => {
    const user = userEvent.setup();
    const onChangeMilli = vi.fn();
    render(<QuantityInput id="qty" name="qty" label="Quantity" unit="KG" onChangeMilli={onChangeMilli} />);
    await user.type(screen.getByLabelText("Quantity"), "40.125");
    expect(onChangeMilli).toHaveBeenLastCalledWith(40125);
  });

  it("shows an Available hint when max is provided", () => {
    render(
      <QuantityInput id="qty" name="qty" label="Quantity" unit="KG" max={40500} onChangeMilli={vi.fn()} />,
    );
    expect(screen.getByText("Available: 40.500 kg")).toBeInTheDocument();
  });

  it("shows a generic hint when no max is provided", () => {
    render(<QuantityInput id="qty" name="qty" label="Quantity" unit="PIECE" onChangeMilli={vi.fn()} />);
    expect(screen.getByText("Whole units")).toBeInTheDocument();
  });
});
