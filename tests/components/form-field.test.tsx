// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { FormField } from "@/components/ui/form-field";

describe("FormField", () => {
  it("renders the label wired to the input via htmlFor/id", () => {
    render(
      <FormField id="qty" label="Quantity">
        <input id="qty" name="qty" />
      </FormField>,
    );
    expect(screen.getByLabelText("Quantity")).toBeInTheDocument();
  });

  it("shows a required marker when required", () => {
    const { container } = render(
      <FormField id="qty" label="Quantity" required>
        <input id="qty" name="qty" />
      </FormField>,
    );
    expect(container.textContent).toContain("*");
  });

  it("renders the hint text", () => {
    render(
      <FormField id="date" label="Date" hint="Format: dd/mm/yyyy">
        <input id="date" name="date" />
      </FormField>,
    );
    expect(screen.getByText("Format: dd/mm/yyyy")).toBeInTheDocument();
  });

  it("renders every error in the list, not just the first (RF-12)", () => {
    render(
      <FormField id="qty" label="Quantity" errors={["Required", "Must be a whole number"]}>
        <input id="qty" name="qty" />
      </FormField>,
    );
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByText("Must be a whole number")).toBeInTheDocument();
  });

  it("renders no error list when there are no errors", () => {
    render(
      <FormField id="qty" label="Quantity" errors={[]}>
        <input id="qty" name="qty" />
      </FormField>,
    );
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
