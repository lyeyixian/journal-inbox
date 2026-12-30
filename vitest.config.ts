import { defineConfig } from "vitest/config";

// One project per test layer. `pnpm test` runs the first two, `pnpm test:e2e` the
// third. See docs/DEVELOPMENT.md.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "acceptance",
          include: ["test/acceptance/**/*.test.ts"],
          setupFiles: ["test/harness/no-network.ts"],
        },
      },
      {
        test: {
          name: "e2e",
          include: ["test/e2e/**/*.test.ts"],
        },
      },
    ],
  },
});
