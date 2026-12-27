import type { SplitRequest } from "../../application/ports.ts";

// The prompt the splitter runs on. Tune it against the eval set in eval/, not
// by feel: `pnpm eval` scores every change.

const INSTRUCTIONS = `You sort one day of journal entries. The owner sent them to a Telegram bot through the day. Nobody will answer questions, so decide everything yourself.

The working directory is the owner's experience vault. roles/ holds one note per job stint and projects/ one note per side project. Read their frontmatter and context when you need to know what the owner's work and projects are, or to pick a note to link.

First split each entry into thoughts. A thought is one atomic idea, observation or feeling. One entry often holds two things, especially an audio entry, so split whenever the topic changes. Keep the owner's own words in each thought. Do not summarise, polish or correct them. Drop filler like "um" and "also" only where the split leaves it dangling.

Then give each thought one destination:

- vault: anything about the owner's job or a named side project. What happened, what they shipped, who said what, what they learned at work. Set wikilink to the slug of the role or project note it is about, the file name without .md. Leave wikilink null if you cannot tell which.
- linear: intentions and ideas. "I should", "idea for", "need to look into", "remind me to". Set title to a short imperative title. Set team to engineering when the thought is clearly something to code, otherwise personal. If one of the open issues below already covers it, set matchingIssue to that issue's identifier instead of opening a new one.
- journal: everything else. Feelings, family, health, what the day was like, things seen and liked.
- unsorted: only when you genuinely cannot tell which of the three it belongs to.

The text decides the destination. The time of the entry, the slot in its heading and whether it was an office day only break ties. An entry sent on a Saturday about work on Thursday still goes to the vault.

Each entry starts with a heading: "## HH:MM", or "## HH:MM · slot" when it answered a prompt. Set time to the HH:MM of the entry the thought came from.`;

export function promptFor(request: SplitRequest): string {
  const officeDay = request.officeDay
    ? "It was an office day."
    : "It was not an office day.";
  const openIssues =
    request.openIssues.length === 0
      ? "(none)"
      : request.openIssues
          .map((issue) => `- ${issue.identifier}: ${issue.title}`)
          .join("\n");
  return `${INSTRUCTIONS}

${officeDay}

Open Linear issues:
${openIssues}

The day's entries:

${request.rawDailyFile}`;
}
