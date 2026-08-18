// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DateText } from "@/components/ui/date-text";

describe("DateText", () => {
  it("renders dd/mm/yyyy regardless of host locale (NFR)", () => {
    render(<DateText value={new Date(Date.UTC(2026, 7, 17))} />);
    expect(screen.getByText("17/08/2026")).toBeInTheDocument();
  });

  it("renders dd/mm/yyyy HH:mm when withTime is set", () => {
    render(<DateText value={new Date(Date.UTC(2026, 7, 17, 9, 5))} withTime />);
    expect(screen.getByText("17/08/2026 09:05")).toBeInTheDocument();
  });
});
