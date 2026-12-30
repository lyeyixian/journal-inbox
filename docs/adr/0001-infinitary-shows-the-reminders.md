# ADR-0001: Infinitary shows the reminders, and this program decides when

**Status:** Accepted (2026-12-30)

## Context

The owner writes in the journal panel in Infinitary, and no longer in the Telegram chat. A reminder must reach the phone of the owner. It must also come at a moment that a device reports, such as the first unlock of the Mac in the evening. In Infinitary, a program cannot show a card that reaches the phone. Only Infinitary and its agents can.

Options: Infinitary asks this program, this program runs a command of Infinitary, a daily rule in Infinitary, a separate notification app, the Telegram chat.

## Decision

This program decides if a reminder is due. Infinitary asks it about once a minute through a read-only MCP tool, and an agent in Infinitary shows the reminder as a card. The program has no Telegram chat and takes no journal entries.

## Consequences

- The tool can only answer the question. A command of Infinitary can also act as the owner, and other programs on the server could then use it. This reason decided between the first two options.
- The answer holds the date and the name of the moment. It holds nothing from the journal.
- The program does not read the journal. It reads the time of the last save, from a file that holds nothing else.
- A daily rule does not know when the Mac unlocks. A separate app shows no card in Infinitary.
- Telegram cannot stop the reminders. With the chat, the program stopped when Telegram refused the bot.
- A reminder comes only while Infinitary runs. It can be about a minute late, and each reminder uses one run of an agent.
- The name of the tool and the form of its answer are a contract. A change to one of them also needs a change in Infinitary.
- To bring the chat back, restore the code from the git history and get a new token from Telegram.
