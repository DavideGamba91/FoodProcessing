// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Money } from "@/components/ui/money";

describe("Money", () => {
  it("renders through formatMWKPlain, never a raw number", () => {
    render(<Money valueMinor={123456} />);
    expect(screen.getByText("1,234.56")).toBeInTheDocument();
  });

  it("always shows 2 decimals, even for whole amounts", () => {
    render(<Money valueMinor={500000} />);
    expect(screen.getByText("5,000.00")).toBeInTheDocument();
  });

  it("applies the tabular utility class for consistent digit width", () => {
    render(<Money valueMinor={100} />);
    expect(screen.getByText("1.00")).toHaveClass("tabular");
  });
});
