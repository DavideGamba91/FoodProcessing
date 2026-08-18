// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ErrorSummary } from "@/components/ui/error-summary";

describe("ErrorSummary — RF-12 (all errors reported at once)", () => {
  it("renders nothing when there are no errors", () => {
    const { container } = render(<ErrorSummary errors={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders every error, not just the first", () => {
    render(
      <ErrorSummary
        errors={[
          { message: "Product is required on line 1" },
          { message: "Quantity is required on line 1" },
          { message: "Customer is required" },
        ]}
      />,
    );
    expect(screen.getByText("Product is required on line 1")).toBeInTheDocument();
    expect(screen.getByText("Quantity is required on line 1")).toBeInTheDocument();
    expect(screen.getByText("Customer is required")).toBeInTheDocument();
  });

  it("uses role=alert so assistive tech announces it immediately", () => {
    render(<ErrorSummary errors={[{ message: "Something is wrong" }]} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("focuses itself when errors are present", () => {
    render(<ErrorSummary errors={[{ message: "Something is wrong" }]} />);
    expect(screen.getByRole("alert")).toHaveFocus();
  });

  it("links an item with a fieldId to that field via an anchor", () => {
    render(<ErrorSummary errors={[{ message: "Quantity is required", fieldId: "line-0-quantity" }]} />);
    const link = screen.getByRole("link", { name: "Quantity is required" });
    expect(link).toHaveAttribute("href", "#line-0-quantity");
  });

  it("renders a plain (non-link) item when there is no fieldId", () => {
    render(<ErrorSummary errors={[{ message: "Insufficient stock for Scamorza" }]} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Insufficient stock for Scamorza")).toBeInTheDocument();
  });
});
