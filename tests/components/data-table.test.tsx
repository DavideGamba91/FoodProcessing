// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

interface Row {
  id: string;
  name: string;
  note: string;
}

const ROWS: Row[] = [
  { id: "1", name: "Scamorza", note: "first" },
  { id: "2", name: "Aged Cheese", note: "second" },
];

const COLUMNS: DataTableColumn<Row>[] = [
  { key: "name", header: "Product", sortKey: "name", render: (r) => r.name },
  { key: "note", header: "Note", render: (r) => r.note },
];

describe("DataTable sorting", () => {
  it("renders a sortable column header as a link that flips the active direction", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.getByRole("link", { name: /Product/ })).toHaveAttribute(
      "href",
      "/price-list?sort=name&dir=desc",
    );
  });

  it("starts an inactive column ascending rather than inheriting the active direction", () => {
    const columns: DataTableColumn<Row>[] = [
      { key: "name", header: "Product", sortKey: "name", render: (r) => r.name },
      { key: "note", header: "Note", sortKey: "note", render: (r) => r.note },
    ];
    render(
      <DataTable
        columns={columns}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "desc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.getByRole("link", { name: /Note/ })).toHaveAttribute(
      "href",
      "/price-list?sort=note&dir=asc",
    );
  });

  it("leaves a column without a sortKey as plain text", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.queryByRole("link", { name: /Note/ })).toBeNull();
    expect(screen.getByText("Note")).toBeInTheDocument();
  });

  it("marks the active column with aria-sort for assistive technology", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.getByRole("columnheader", { name: /Product/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect(screen.getByRole("columnheader", { name: /Note/ })).not.toHaveAttribute("aria-sort");
  });

  it("carries the current filters into the sort link, so sorting does not clear them", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
        params={{ q: "cheese", page: "4" }}
      />,
    );
    // page is dropped: re-sorting invalidates the current offset.
    expect(screen.getByRole("link", { name: /Product/ })).toHaveAttribute(
      "href",
      "/price-list?q=cheese&sort=name&dir=desc",
    );
  });

  it("renders headers as plain text when the table is not sortable at all", () => {
    render(<DataTable columns={COLUMNS} rows={ROWS} getRowKey={(r) => r.id} emptyMessage="none" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Product")).toBeInTheDocument();
  });

  it("still shows the empty message when there are no rows", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={[]}
        getRowKey={(r) => r.id}
        emptyMessage="No products match these filters."
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.getByText("No products match these filters.")).toBeInTheDocument();
  });
});
