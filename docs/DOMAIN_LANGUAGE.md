# Domain language

Tickets, code, file names and events all use these words and no synonyms.

| Word         | Meaning                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| Event        | A named signal from a device, like `mac_unlocked`. Carries no meaning on its own.                             |
| Event intake | The HTTP route on the tailnet that devices post events to.                                                    |
| Event log    | The events of one day, one JSON object per line in that day's folder. Append only.                            |
| Day          | A Singapore calendar day, `YYYY-MM-DD`. The event log is split by day.                                        |
| Reminder     | The one thing due in an evening, asking the owner to write. This program says it is due, Infinitary shows it. |
| Moment       | What made a reminder due: `mac_unlocked` or `set_time`.                                                       |
| Last save    | When the owner last saved in the journal panel. The time only, never words.                                   |

## Words to avoid

- "Entry" and "note". Journal text lives in the journal panel, not here.
- "Prompt" and "notification". Say reminder.
- "Trigger". It blurs event and moment.
