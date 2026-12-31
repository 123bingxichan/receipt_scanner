import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  // Pages are tested by calling them, so compile JSX the way Next.js does.
  esbuild: { jsx: "automatic" },
  test: {
    include: ["tests/**/*.test.ts"],
    // Password hashing is slow on purpose, and slower still while other tests run.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      // Tests never call the item lookup services; tests/unit/item-lookup.test.ts stubs them.
      ITEM_LOOKUP: "off",
      // Act as the local user, with no limits that need a database. The tests of sign-in and of the
      // limits turn these back on. Neither setting does anything in a production build.
      LOCAL_NO_SIGN_IN: "on",
      SERVER_REACH: "this-computer",
      RATE_LIMITS: "off"
    }
  }
});
