import { readdir } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Reads the real vault from .env and writes nothing to it. The writer's unit
// test covers the bullet format against a temp folder. This proves the vault
// still has the layout the writer and the splitter's wikilinks assume.
const vaultDir = process.env.VAULT_DIR;

describe.skipIf(!vaultDir)("vault adapter", () => {
  it("has a journal folder of daily files and role and project notes to link", async () => {
    const vault = vaultDir ?? "";
    const entries = await readdir(vault);
    expect(entries).toEqual(
      expect.arrayContaining(["journal", "roles", "projects"]),
    );
    const journal = await readdir(path.join(vault, "journal"));
    for (const file of journal.filter((name) => !name.startsWith("."))) {
      expect(file).toMatch(/^\d{4}-\d{2}-\d{2}\.md$/);
    }
    expect(
      (await readdir(path.join(vault, "roles"))).some((file) =>
        file.endsWith(".md"),
      ),
    ).toBe(true);
  });
});
