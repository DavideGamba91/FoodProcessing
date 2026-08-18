import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolves the "@/*" alias from tsconfig.json natively; Vite 8 supports
    // this directly, so the vite-tsconfig-paths plugin is not needed.
    tsconfigPaths: true,
    alias: {
      // Next's webpack build aliases "server-only" to a no-op inside the
      // server bundle graph and lets it throw only when a client bundle
      // tries to import it. Vitest has no such graph, so without this
      // alias every module that imports "server-only" (guard.ts,
      // with-api-auth.ts, audit.ts, ...) would throw unconditionally.
      "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // Component tests opt into jsdom per-file with:
    //   // @vitest-environment jsdom
    setupFiles: ["./tests/setup.ts"],
  },
});
