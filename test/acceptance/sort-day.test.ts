import { describe, expect, it } from "vitest";
import { createWorld } from "../harness/world.ts";

// Scenarios read as given, when, then. Times are Singapore wall clock.
// 2026-09-22 is a Tuesday. The splitter is a fake returning canned thoughts,
// so these scenarios check routing, not the LLM's judgement.

const DAY = "2026-09-22";

describe("the sort run", () => {
  it("puts an entry about work in the vault with the wikilink it guessed", async () => {
    const world = createWorld();

    // given the owner sent a thought about work
    world.clock.set("2026-09-22 18:05");
    await world.ownerSends("shipped the export screen, had to redo the layout");

    // and the splitter reads it as about the payments role
    world.thoughtSplitter.thoughts = [
      {
        destination: "vault",
        time: "18:05",
        text: "shipped the export screen, had to redo the layout",
        wikilink: "acme-payments",
      },
    ];

    // when the day is sorted
    await world.sortDay(DAY);

    // then the vault gets it for that day, wikilink and all
    expect(world.vault.written).toEqual([
      {
        day: DAY,
        thought: {
          destination: "vault",
          time: "18:05",
          text: "shipped the export screen, had to redo the layout",
          wikilink: "acme-payments",
        },
      },
    ]);
    expect(world.linear.issues).toEqual([]);
    expect(world.journal.written).toEqual([]);
  });

  it("makes an intention a Linear issue with the owner's words as its body", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:10");
    await world.ownerSends("I should look into a standing desk");
    world.thoughtSplitter.thoughts = [
      {
        destination: "linear",
        time: "21:10",
        text: "I should look into a standing desk",
        title: "Look into a standing desk",
        target: { kind: "issue", team: "personal" },
      },
    ];

    await world.sortDay(DAY);

    expect(world.linear.issues).toEqual([
      {
        identifier: "LIFE-1",
        title: "Look into a standing desk",
        body: "I should look into a standing desk",
        labels: [],
      },
    ]);
  });

  it("comments on an open issue the thought matches instead of opening another", async () => {
    const world = createWorld();

    // given LIFE-40 is open
    world.linear.open = [
      { identifier: "LIFE-40", title: "Buy a standing desk" },
    ];
    world.clock.set("2026-09-22 21:10");
    await world.ownerSends("the Uplift one is on sale");
    world.thoughtSplitter.thoughts = [
      {
        destination: "linear",
        time: "21:10",
        text: "the Uplift one is on sale",
        title: "Uplift desk on sale",
        target: { kind: "comment", issue: "LIFE-40" },
      },
    ];

    await world.sortDay(DAY);

    // then the splitter was shown the open issues
    expect(world.thoughtSplitter.requests[0]?.openIssues).toEqual([
      { identifier: "LIFE-40", title: "Buy a standing desk" },
    ]);
    // and the thought became a comment on LIFE-40, with no new issue
    expect(world.linear.comments).toEqual([
      { issue: "LIFE-40", body: "the Uplift one is on sale" },
    ]);
    expect(world.linear.issues).toEqual([]);
  });

  it("files a thought it cannot place as a Personal Life issue labelled Unsorted", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 22:00");
    await world.ownerSends("the thing with the blue folder");
    world.thoughtSplitter.thoughts = [
      {
        destination: "linear",
        time: "22:00",
        text: "the thing with the blue folder",
        title: "the thing with the blue folder",
        target: { kind: "unsorted" },
      },
    ];

    await world.sortDay(DAY);

    expect(world.linear.issues).toEqual([
      {
        identifier: "LIFE-1",
        title: "the thing with the blue folder",
        body: "the thing with the blue folder",
        labels: ["Unsorted"],
      },
    ]);
  });

  it("routes each of two topics in one audio entry on its own", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 19:30");
    await world.ownerSends(
      "standup ran long because of the release. also my knee hurts after the run",
    );
    world.thoughtSplitter.thoughts = [
      {
        destination: "vault",
        time: "19:30",
        text: "standup ran long because of the release",
      },
      {
        destination: "journal",
        time: "19:30",
        text: "my knee hurts after the run",
      },
    ];

    await world.sortDay(DAY);

    expect(world.vault.written.map(({ thought }) => thought.text)).toEqual([
      "standup ran long because of the release",
    ]);
    expect(world.journal.written.map(({ thought }) => thought.text)).toEqual([
      "my knee hurts after the run",
    ]);
  });

  it("writes a sort record naming every thought's destination and where it landed", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:00");
    await world.ownerSends("a day of three things");
    world.thoughtSplitter.thoughts = [
      { destination: "vault", time: "21:00", text: "work thing" },
      {
        destination: "linear",
        time: "21:00",
        text: "idea for the bot",
        title: "Idea for the bot",
        target: { kind: "issue", team: "engineering" },
      },
      { destination: "journal", time: "21:00", text: "felt calm" },
    ];

    await world.sortDay(DAY);

    const record = await world.sortRecords.read(DAY);
    expect(
      record?.thoughts.map(({ thought, ref }) => [thought.destination, ref]),
    ).toEqual([
      ["vault", "journal/2026-09-22.md"],
      ["linear", "ENG-1"],
      ["journal", "2026-09-22.md"],
    ]);
  });

  it("sends a morning report naming every destination and issue", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:00");
    await world.ownerSends("a busy day");
    world.thoughtSplitter.thoughts = [
      { destination: "vault", time: "21:00", text: "one" },
      { destination: "vault", time: "21:00", text: "two" },
      { destination: "vault", time: "21:00", text: "three" },
      {
        destination: "linear",
        time: "21:00",
        text: "I should call the bank",
        title: "Call the bank",
        target: { kind: "issue", team: "personal" },
      },
      { destination: "journal", time: "21:00", text: "four" },
      { destination: "journal", time: "21:00", text: "five" },
    ];
    await world.sortDay(DAY);

    // when the morning report goes out
    await world.sendReport(DAY);

    expect(world.messageSender.sent).toEqual([
      "sorted: 3 to vault, 1 Linear issue LIFE-1, 2 personal",
    ]);
  });

  it("moves a thought on the next run when a correction names its issue", async () => {
    const world = createWorld();

    // given Tuesday's run put a work thought in Linear as LIFE-1
    world.clock.set("2026-09-22 18:00");
    await world.ownerSends("need to look into the flaky deploy at work");
    world.thoughtSplitter.thoughts = [
      {
        destination: "linear",
        time: "18:00",
        text: "need to look into the flaky deploy at work",
        title: "Look into the flaky deploy",
        target: { kind: "issue", team: "personal" },
      },
    ];
    await world.sortDay(DAY);

    // when on Wednesday the owner replies with a correction
    world.clock.set("2026-09-23 08:30");
    await world.ownerSends("LIFE-1 should be vault");
    world.thoughtSplitter.thoughts = [];
    await world.sortDay("2026-09-23");

    // then the issue is taken back and the thought is in Tuesday's vault file
    expect(world.linear.issues).toEqual([]);
    expect(world.vault.written).toEqual([
      {
        day: DAY,
        thought: {
          destination: "vault",
          time: "18:00",
          text: "need to look into the flaky deploy at work",
        },
      },
    ]);

    // and Tuesday's record now says vault
    const tuesday = await world.sortRecords.read(DAY);
    expect(
      tuesday?.thoughts.map(({ thought, ref }) => [thought.destination, ref]),
    ).toEqual([["vault", "journal/2026-09-22.md"]]);

    // and the correction was never split as a thought of its own
    expect(world.thoughtSplitter.requests).toHaveLength(1);

    // and Wednesday's report says what moved
    await world.sendReport("2026-09-23");
    expect(world.messageSender.sent).toEqual([
      "sorted: nothing; moved LIFE-1 to vault",
    ]);
  });

  it("moves a vault or journal thought when a correction quotes its words", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 20:00");
    await world.ownerSends("idea: bot should ask about sleep");
    world.thoughtSplitter.thoughts = [
      {
        destination: "journal",
        time: "20:00",
        text: "idea: bot should ask about sleep",
      },
    ];
    await world.sortDay(DAY);

    world.clock.set("2026-09-23 08:30");
    await world.ownerSends('"ask about sleep" should be linear');
    await world.sortDay("2026-09-23");

    expect(world.journal.written).toEqual([]);
    expect(world.linear.issues).toEqual([
      {
        identifier: "LIFE-1",
        title: "idea: bot should ask about sleep",
        body: "idea: bot should ask about sleep",
        labels: [],
      },
    ]);
    await world.sendReport("2026-09-23");
    expect(world.messageSender.sent).toEqual([
      'sorted: nothing; moved "ask about sleep" to LIFE-1',
    ]);
  });

  it("tells the splitter whether it was an office day, so it can break ties", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 09:20");
    await world.handleEvent("arrived_office");
    await world.ownerSends("long day");

    await world.sortDay(DAY);

    expect(world.thoughtSplitter.requests).toEqual([
      {
        rawDailyFile: "## 09:20\n\nlong day\n\n",
        officeDay: true,
        openIssues: [],
      },
    ]);
  });

  it("does nothing the second time a day is sorted", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:00");
    await world.ownerSends("felt calm");
    world.thoughtSplitter.thoughts = [
      { destination: "journal", time: "21:00", text: "felt calm" },
    ];

    await world.sortDay(DAY);
    await world.sortDay(DAY);

    expect(world.journal.written).toHaveLength(1);
    expect(world.thoughtSplitter.requests).toHaveLength(1);
  });

  it("skips the splitter on a day with no entries", async () => {
    const world = createWorld();

    await world.sortDay(DAY);
    await world.sendReport(DAY);

    expect(world.thoughtSplitter.requests).toEqual([]);
    expect(world.messageSender.sent).toEqual(["sorted: nothing"]);
  });

  it("opens a new issue when the splitter names an issue that is not open", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:10");
    await world.ownerSends("the Uplift one is on sale");
    world.thoughtSplitter.thoughts = [
      {
        destination: "linear",
        time: "21:10",
        text: "the Uplift one is on sale",
        title: "Uplift desk on sale",
        target: { kind: "comment", issue: "LIFE-999" },
      },
    ];

    await world.sortDay(DAY);

    expect(world.linear.comments).toEqual([]);
    expect(world.linear.issues).toMatchObject([
      { identifier: "LIFE-1", title: "Uplift desk on sale" },
    ]);
  });

  it("files every entry as Unsorted when the splitter fails", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 09:20");
    await world.ownerSends("standup went long again");
    world.clock.set("2026-09-22 21:05");
    await world.ownerSends("tired");
    world.thoughtSplitter.failure = new Error("Not logged in");

    const outcome = await world.sortDay(DAY);

    expect(outcome.splitFailure).toBe("Not logged in");
    expect(world.linear.issues).toEqual([
      {
        identifier: "LIFE-1",
        title: "standup went long again",
        body: "standup went long again",
        labels: ["Unsorted"],
      },
      {
        identifier: "LIFE-2",
        title: "tired",
        body: "tired",
        labels: ["Unsorted"],
      },
    ]);
    await world.sendReport(DAY);
    expect(world.messageSender.sent).toEqual([
      "sorted: 2 unsorted LIFE-1, LIFE-2",
    ]);
  });

  it("applies a correction sent a few days late to the day that holds the thought", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 18:00");
    await world.ownerSends("need to look into the flaky deploy at work");
    world.thoughtSplitter.thoughts = [
      {
        destination: "linear",
        time: "18:00",
        text: "need to look into the flaky deploy at work",
        title: "Look into the flaky deploy",
        target: { kind: "issue", team: "personal" },
      },
    ];
    await world.sortDay(DAY);
    world.thoughtSplitter.thoughts = [];
    await world.sortDay("2026-09-23");
    await world.sortDay("2026-09-24");

    // when the correction comes on Friday
    world.clock.set("2026-09-25 08:30");
    await world.ownerSends("LIFE-1 should be vault");
    await world.sortDay("2026-09-25");

    expect(world.linear.issues).toEqual([]);
    expect(world.vault.written).toMatchObject([{ day: DAY }]);
  });

  it("says when a correction names no thought it can find", async () => {
    const world = createWorld();
    world.clock.set("2026-09-23 08:30");
    await world.ownerSends("LIFE-99 should be journal");

    await world.sortDay("2026-09-23");
    await world.sendReport("2026-09-23");

    expect(world.messageSender.sent).toEqual([
      "sorted: nothing; no thought matched LIFE-99",
    ]);
  });
});
