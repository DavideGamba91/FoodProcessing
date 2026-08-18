// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";

const FIELDS: FilterField[] = [
  { kind: "text", name: "q", label: "Product" },
  {
    kind: "select",
    name: "unit",
    label: "Unit",
    options: [
      { value: "", label: "All" },
      { value: "KG", label: "kg" },
      { value: "PIECE", label: "piece" },
    ],
  },
  { kind: "date", name: "from", label: "From" },
];

describe("TableFilters", () => {
  it("submits by GET so filter state lands in the URL", () => {
    const { container } = render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    const form = container.querySelector("form");
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/price-list");
  });

  it("shows the currently applied values so the form reflects the URL", () => {
    render(
      <TableFilters action="/price-list" fields={FIELDS} values={{ q: "cheese", unit: "KG" }} />,
    );
    expect(screen.getByLabelText(/Product/)).toHaveValue("cheese");
    expect(screen.getByLabelText(/Unit/)).toHaveValue("KG");
  });

  it("labels every control, so the form is usable without sighted guessing", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    expect(screen.getByLabelText(/Product/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Unit/)).toBeInTheDocument();
    expect(screen.getByLabelText(/From/)).toBeInTheDocument();
  });

  it("offers a clear link back to the unfiltered table when filters are applied", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{ q: "cheese" }} />);
    expect(screen.getByRole("link", { name: /Clear/ })).toHaveAttribute("href", "/price-list");
  });

  it("hides the clear link when nothing is filtered", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    expect(screen.queryByRole("link", { name: /Clear/ })).toBeNull();
  });

  it("treats an empty string as no filter, so a cleared box does not look active", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{ q: "" }} />);
    expect(screen.queryByRole("link", { name: /Clear/ })).toBeNull();
  });

  it("keeps the current sort when the filter form is submitted", () => {
    const { container } = render(
      <TableFilters
        action="/price-list"
        fields={FIELDS}
        values={{}}
        hidden={{ sort: "name", dir: "desc" }}
      />,
    );
    const sortInput = container.querySelector('input[name="sort"]');
    expect(sortInput).toHaveAttribute("type", "hidden");
    expect(sortInput).toHaveValue("name");
    expect(container.querySelector('input[name="dir"]')).toHaveValue("desc");
  });

  it("renders every option of a select", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    expect(screen.getByRole("option", { name: "All" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "kg" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "piece" })).toBeInTheDocument();
  });
});
