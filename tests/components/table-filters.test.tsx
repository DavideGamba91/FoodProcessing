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

  /**
   * Alignment regression guard. Sales and Expenses mix date fields with
   * selects; a date field rendering an extra trailing hint, or a control of a
   * different height, knocks the whole row off its baseline.
   */
  it("gives every control the same height so the row shares one baseline", () => {
    const { container } = render(
      <TableFilters action="/sales" fields={FIELDS} values={{}} />,
    );
    const controls = [
      ...container.querySelectorAll("input:not([type=hidden]), select, button"),
    ];
    expect(controls.length).toBeGreaterThan(3);
    for (const control of controls) {
      expect(control.className).toContain("h-9");
    }
  });

  it("wraps every field in an identically shaped stack", () => {
    const { container } = render(<TableFilters action="/sales" fields={FIELDS} values={{}} />);
    // One wrapper per field, each a label + control column — no field carries
    // an extra descendant that would make it taller than its neighbours.
    const wrappers = [...container.querySelectorAll("form > div.flex.flex-col")];
    expect(wrappers).toHaveLength(FIELDS.length);
    for (const wrapper of wrappers) {
      expect(wrapper.querySelectorAll("label")).toHaveLength(1);
      expect(wrapper.children).toHaveLength(2);
    }
  });

  it("states the date format once for the row, not under each date field", () => {
    render(<TableFilters action="/sales" fields={FIELDS} values={{}} />);
    expect(screen.getAllByText(/dd\/mm\/yyyy/)).toHaveLength(1);
  });

  it("omits the date hint entirely when no field is a date", () => {
    const noDates: FilterField[] = [{ kind: "text", name: "q", label: "Product" }];
    render(<TableFilters action="/price-list" fields={noDates} values={{}} />);
    expect(screen.queryByText(/dd\/mm\/yyyy/)).toBeNull();
  });
});
