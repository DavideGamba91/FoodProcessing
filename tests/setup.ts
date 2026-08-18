import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// @testing-library/react's auto-cleanup relies on a global afterEach hook
// registered by its own module side effect, which only fires when Vitest's
// `test.globals` is enabled. This project deliberately keeps `globals` off
// (see vitest.config.mts) so pure modules stay framework-free, so cleanup
// is wired explicitly here instead.
afterEach(() => {
  cleanup();
});
