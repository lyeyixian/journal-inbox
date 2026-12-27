import type { LinearClient } from "@linear/sdk";
import type { LinearWriter, OpenIssue } from "../../application/ports.ts";
import type { Day } from "../../domain/day.ts";
import type { Landing } from "../../domain/sort-record.ts";
import type { LinearTeam, LinearThought } from "../../domain/thought.ts";

const TEAM_KEYS: Record<LinearTeam, string> = {
  personal: "LIFE",
  engineering: "ENG",
};
const UNSORTED_LABEL = "Unsorted";

const OPEN_ISSUE_LIMIT = 250;

/**
 * Writes thoughts to Linear: a new issue with the thought as its body, a
 * comment on the open issue it matched, or a Personal Life issue labelled
 * Unsorted. Taking one back deletes the comment, or moves the issue to trash.
 */
export class LinearSdkWriter implements LinearWriter {
  private readonly client: LinearClient;

  constructor(client: LinearClient) {
    this.client = client;
  }

  async openIssues(): Promise<OpenIssue[]> {
    const issues = await this.client.issues({
      first: OPEN_ISSUE_LIMIT,
      filter: {
        team: { key: { in: Object.values(TEAM_KEYS) } },
        state: { type: { nin: ["completed", "canceled"] } },
      },
    });
    return issues.nodes.map(({ identifier, title }) => ({ identifier, title }));
  }

  async write(_day: Day, thought: LinearThought): Promise<Landing> {
    const { target } = thought;
    if (target.kind === "comment") {
      const issue = await this.client.issue(target.issue);
      const payload = await this.client.createComment({
        issueId: issue.id,
        body: thought.text,
      });
      if (payload.commentId === undefined) {
        throw new Error(`Linear made no comment on ${issue.identifier}`);
      }
      return { ref: issue.identifier, commentId: payload.commentId };
    }

    const teamKey =
      target.kind === "issue" ? TEAM_KEYS[target.team] : TEAM_KEYS.personal;
    const payload = await this.client.createIssue({
      teamId: await this.teamId(teamKey),
      title: thought.title,
      description: thought.text,
      ...(target.kind === "unsorted"
        ? { labelIds: [await this.unsortedLabelId()] }
        : {}),
    });
    const issue = await payload.issue;
    if (issue === undefined)
      throw new Error(`Linear made no issue in ${teamKey}`);
    return { ref: issue.identifier };
  }

  async remove(
    _day: Day,
    _thought: LinearThought,
    landing: Landing,
  ): Promise<void> {
    if (landing.commentId !== undefined) {
      await this.client.deleteComment(landing.commentId);
      return;
    }
    const issue = await this.client.issue(landing.ref);
    await this.client.deleteIssue(issue.id);
  }

  private async teamId(key: string): Promise<string> {
    const teams = await this.client.teams({ filter: { key: { eq: key } } });
    const team = teams.nodes[0];
    if (team === undefined) throw new Error(`No Linear team with key ${key}`);
    return team.id;
  }

  private async unsortedLabelId(): Promise<string> {
    const labels = await this.client.issueLabels({
      filter: {
        name: { eq: UNSORTED_LABEL },
        team: { key: { eq: TEAM_KEYS.personal } },
      },
    });
    const label = labels.nodes[0];
    if (label === undefined) {
      throw new Error(
        `No ${UNSORTED_LABEL} label in Linear team ${TEAM_KEYS.personal}`,
      );
    }
    return label.id;
  }
}
