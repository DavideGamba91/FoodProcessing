// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MoneyInput } from "@/components/ui/money-input";

describe("MoneyInput", () => {
  it("initialises from valueMinor formatted as plain decimal text", () => {
    render(<MoneyInput id="price" name="price" label="Price" valueMinor={450000} />);
    expect(screen.getByLabelText("Price")).toHaveValue("4500.00");
  });

  it("reports minor units on change for a valid amount", async () => {
    const user = userEvent.setup();
    const onChangeMinor = vi.fn();
    render(<MoneyInput id="price" name="price" label="Price" valueMinor={0} onChangeMinor={onChangeMinor} />);

    const input = screen.getByLabelText("Price");
    await user.clear(input);
    await user.type(input, "12.50");

    expect(onChangeMinor).toHaveBeenLastCalledWith(1250);
  });

  it("reports null while the input is not a valid amount", async () => {
    const user = userEvent.setup();
    const onChangeMinor = vi.fn();
    render(<MoneyInput id="price" name="price" label="Price" valueMinor={0} onChangeMinor={onChangeMinor} />);

    const input = screen.getByLabelText("Price");
    await user.clear(input);
    await user.type(input, "12.555");

    expect(onChangeMinor).toHaveBeenLastCalledWith(null);
  });
});
