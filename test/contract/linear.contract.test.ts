import { LinearClient } from "@linear/sdk";
import { describe, expect, it } from "vitest";
import { LinearSdkWriter } from "../../src/infrastructure/linear/linear-sdk-writer.ts";

// Hits the real Linear workspace from .env. Opens throwaway Personal Life
// issues, comments on one, and takes everything back to the trash.
const apiKey = process.env.LINEAR_API_KEY;

describe.skipIf(!apiKey)("linear adapter", () => {
  const client = new LinearClient({ apiKey: apiKey ?? "" });
  const writer = new LinearSdkWriter(client);
  const base = { destination: "linear", time: "09:00" } as const;

  it("opens an issue, comments on it, and takes both back", async () => {
    const issue = {
      ...base,
      text: "contract test: this issue deletes itself",
      title: "contract test: delete me",
      target: { kind: "issue", team: "personal" },
    } as const;
    const opened = await writer.write("2026-09-22", issue);
    expect(opened.ref).toMatch(/^LIFE-\d+$/);
    expect(await writer.openIssues()).toContainEqual({
      identifier: opened.ref,
      title: "contract test: delete me",
    });

    const comment = {
      ...base,
      text: "contract test: this comment deletes itself",
      title: "unused",
      target: { kind: "comment", issue: opened.ref },
    } as const;
    const commented = await writer.write("2026-09-22", comment);
    expect(commented).toEqual({
      ref: opened.ref,
      commentId: expect.any(String),
    });

    await writer.remove("2026-09-22", comment, commented);
    await writer.remove("2026-09-22", issue, opened);
    expect(
      (await writer.openIssues()).map(({ identifier }) => identifier),
    ).not.toContain(opened.ref);
  });

  it("files an unsorted thought under the Unsorted label", async () => {
    const unsorted = {
      ...base,
      text: "contract test: unsorted, deletes itself",
      title: "contract test: unsorted, delete me",
      target: { kind: "unsorted" },
    } as const;

    const landing = await writer.write("2026-09-22", unsorted);

    expect(landing.ref).toMatch(/^LIFE-\d+$/);
    const labels = await (await client.issue(landing.ref)).labels();
    expect(labels.nodes.map(({ name }) => name)).toEqual(["Unsorted"]);
    await writer.remove("2026-09-22", unsorted, landing);
  });
});
