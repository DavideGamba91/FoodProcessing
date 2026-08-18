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

  it("shows an icon alongside the text, hidden from screen readers", () => {
    const { container } = render(
      <BlockingBanner title="Sale rejected" reason="Insufficient stock for Scamorza." />,
    );
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("lists every problem at once, as RF-12 requires", () => {
    render(
      <BlockingBanner
        title="The sale could not be saved"
        reason="Fix the problems below and try again."
        details={[
          "Customer is required.",
          "Sale date is required.",
          "Line 2: quantity is required.",
        ]}
      />,
    );
    expect(screen.getByText("Customer is required.")).toBeInTheDocument();
    expect(screen.getByText("Sale date is required.")).toBeInTheDocument();
    expect(screen.getByText("Line 2: quantity is required.")).toBeInTheDocument();
  });
});
