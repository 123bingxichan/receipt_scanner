import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { NOT_EXPORTED, ownedModels } from "@/lib/db/export";

/** Read from prisma/schema.prisma, so these cover tables added later. */
const models = Prisma.dmmf.datamodel.models;

describe("whose data each table holds", () => {
  it("is known for every table: exported with its person's data, or listed with the reason it isn't", () => {
    const known = new Set([...ownedModels(), ...Object.keys(NOT_EXPORTED)]);
    expect(models.map((m) => m.name).filter((name) => !known.has(name))).toEqual([]);
  });

  it("is deleted together with the account", () => {
    for (const model of models.filter((m) => m.fields.some((f) => f.name === "userId"))) {
      const user = model.fields.find((f) => f.type === "User");
      expect([model.name, user?.isRequired, user?.relationOnDelete]).toEqual([model.name, true, "Cascade"]);
    }
  });
});
