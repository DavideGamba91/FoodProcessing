// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Pagination } from "@/components/ui/pagination";

describe("Pagination", () => {
  it("renders nothing when there is only one page", () => {
    const { container } = render(<Pagination page={1} pageCount={1} baseHref="/sales" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("disables Previous on the first page", () => {
    render(<Pagination page={1} pageCount={3} baseHref="/sales" />);
    expect(screen.queryByRole("link", { name: "Previous" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next" })).toBeInTheDocument();
  });

  it("disables Next on the last page", () => {
    render(<Pagination page={3} pageCount={3} baseHref="/sales" />);
    expect(screen.getByRole("link", { name: "Previous" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Next" })).not.toBeInTheDocument();
  });

  it("links to the bare base href for page 1, and ?page=N otherwise", () => {
    render(<Pagination page={2} pageCount={3} baseHref="/sales" />);
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/sales");
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/sales?page=3");
  });

  it("shows the current page and total", () => {
    render(<Pagination page={2} pageCount={5} baseHref="/expenses" />);
    expect(screen.getByText("Page 2 of 5")).toBeInTheDocument();
  });

  it("carries sort and filter params into the page links", () => {
    render(
      <Pagination
        page={2}
        pageCount={3}
        baseHref="/sales"
        params={{ sort: "date", dir: "desc", q: "" }}
      />,
    );
    // The empty q is dropped; page 1 stays the bare canonical URL.
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/sales?sort=date&dir=desc&page=3",
    );
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/sales?sort=date&dir=desc",
    );
  });
});
