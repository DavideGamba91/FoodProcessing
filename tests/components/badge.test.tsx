// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/ui/badge";

describe("Badge", () => {
  it("renders its text so status never depends on colour alone", () => {
    render(<Badge tone="danger">Inactive</Badge>);
    expect(screen.getByText("Inactive")).toBeInTheDocument();
  });

  it("pairs meaningful tones with an icon, hidden from screen readers", () => {
    const { container } = render(<Badge tone="danger">Inactive</Badge>);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("leaves the neutral tone iconless, since it signals nothing", () => {
    const { container } = render(<Badge>Wholesale</Badge>);
    expect(container.querySelector("svg")).toBeNull();
  });
});
