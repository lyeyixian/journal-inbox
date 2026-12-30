# Domain language

Tickets, code, file names and events all use these words and no synonyms.

| Word           | Meaning                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| Event          | A named signal from a device, like `mac_unlocked`. Carries no meaning on its own.                          |
| Event intake   | The HTTP route on the tailnet that devices post events to.                                                 |
| Event log      | The events of one day, one JSON object per line in that day's folder. Append only.                         |
| Day            | A Singapore calendar day, `YYYY-MM-DD`. The event log is split by day.                                     |

## Words to avoid

- "Entry" and "note". Journal text lives in the journal panel, not here.
- "Trigger". It blurs event and rule.
