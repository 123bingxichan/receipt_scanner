import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  // Tests never call the item lookup services; tests/unit/item-lookup.test.ts stubs them.
  test: { include: ["tests/**/*.test.ts"], env: { ITEM_LOOKUP: "off" } }
});
