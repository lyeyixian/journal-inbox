import { defineConfig } from "vitest/config";

// Two projects, one per test layer. `pnpm test` runs both. See docs/DEVELOPMENT.md.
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
    ],
  },
});
