// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { BlockingBanner } from "@/components/ui/blocking-banner";

/**
 * SDD section 3, "messaggistica di blocco": every blocking operation must
 * show a clear reason. The component's `reason` prop is required at the
 * type level (see the component's own tests below for the render check);
 * this file confirms the reason always actually renders.
 */
describe("BlockingBanner", () => {
  it("always renders both a title and a reason", () => {
    render(<BlockingBanner title="Sale rejected" reason="Requested quantity exceeds available stock." />);
    expect(screen.getByText("Sale rejected")).toBeInTheDocument();
    expect(screen.getByText("Requested quantity exceeds available stock.")).toBeInTheDocument();
  });

  it("uses role=alert", () => {
    render(<BlockingBanner title="Sale rejected" reason="Reason text" />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("defaults to the error variant", () => {
    render(<BlockingBanner title="Sale rejected" reason="Reason text" />);
    expect(screen.getByRole("alert")).toHaveClass("text-danger");
  });

  it("supports a warning variant for non-fatal notices", () => {
    render(<BlockingBanner title="Low stock" reason="Only 2.000 kg remaining" variant="warning" />);
    expect(screen.getByRole("alert")).toHaveClass("text-warn");
  });
});
