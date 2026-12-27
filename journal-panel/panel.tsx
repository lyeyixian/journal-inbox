import type { PanelProps } from "@infinitary/contracts";
import { Button, TextArea } from "@infinitary/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { dayName } from "./entry.ts";
import type { Day, When } from "./journal.ts";

type Draft = { id: string; text: string };
const fresh = (): Draft => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text: "" });
const row = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-2)" } as const;
const quiet = { margin: 0, color: "var(--fg-3)" } as const;

export default function Panel({ invoke, asks, rail }: PanelProps) {
  const [draft, setDraft] = useState<Draft>(fresh);
  const [last, setLast] = useState<When | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const [shown, setShown] = useState<Day | "failed" | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(draft);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saving = useRef(false);
  // The words as the server last had them: while the box still shows those, another device's words may replace them.
  const settled = useRef("");
  const loaded = useRef(false);

  const put = (next: Draft) => {
    latest.current = next;
    setDraft(next);
  };

  const catchUp = useCallback(async () => {
    const { kept, last: saved } = (await invoke("start", null)) as { kept: Draft | null; last: When | null };
    const first = !loaded.current;
    loaded.current = true;
    if (saved) setLast(saved);
    if (latest.current.text === settled.current) {
      put(kept ?? fresh());
      settled.current = latest.current.text;
    } else if (first && kept) {
      // Words typed before the server answered go after the ones it kept, so neither is lost.
      put({ id: kept.id, text: `${kept.text}\n${latest.current.text}` });
    }
  }, [invoke]);
  useEffect(() => void catchUp().catch(() => {}), [catchUp]);

  // The shortcut asks for "write", and F6 brings the keyboard here: both put the cursor in the box.
  useEffect(() => {
    const write = () => box.current?.focus();
    const stops = [asks.subscribe((name) => name === "write" && write()), asks.onFocus(write)];
    return () => {
      for (const stop of stops) stop();
    };
  }, [asks]);

  // Entries are hidden again every time the panel is opened.
  useEffect(() => {
    if (rail?.collapsed) setShown(null);
  }, [rail?.collapsed]);

  // At most one keep a second while typing, so a closed page loses about a second of words.
  const keepSoon = () => {
    timer.current ??= setTimeout(async () => {
      timer.current = undefined;
      try {
        if (!loaded.current) await catchUp();
        const sent = latest.current;
        await invoke("keep", sent);
        settled.current = sent.text;
      } catch {
        // The words stay in the box, and the next key tries again.
      }
    }, 1000);
  };

  const type = (text: string) => {
    put({ ...latest.current, text });
    keepSoon();
  };

  const show = async (day?: string) => {
    try {
      setShown((await invoke("day", day ? { day } : null)) as Day);
    } catch {
      setShown("failed");
    }
  };

  const save = async () => {
    const sent = latest.current;
    if (saving.current || sent.text.trim() === "") return;
    saving.current = true;
    clearTimeout(timer.current);
    timer.current = undefined;
    setState("saving");
    try {
      setLast((await invoke("save", { ...sent, zone: Intl.DateTimeFormat().resolvedOptions().timeZone })) as When);
      // Words typed while the save was on its way start the next entry.
      const now = latest.current.text;
      settled.current = "";
      put({ ...fresh(), text: now.startsWith(sent.text) ? now.slice(sent.text.length).trimStart() : now });
      if (latest.current.text) keepSoon();
      setState("idle");
      if (shown) await show();
    } catch {
      setState("failed");
    } finally {
      saving.current = false;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
      <TextArea
        ref={box}
        aria-label="Journal entry"
        placeholder="What's on your mind?"
        rows={6}
        style={{ resize: "none", fieldSizing: "content", minHeight: "calc(6lh + 20px)", maxHeight: "calc(14lh + 20px)" }}
        value={draft.text}
        onFocus={() => void catchUp().catch(() => {})}
        onChange={(event) => type(event.target.value)}
        onSend={() => void save()}
      />
      <div style={row}>
        <span role="status" style={{ fontSize: "var(--text-sm)", color: state === "failed" ? "var(--danger)" : "var(--fg-3)" }}>
          {state === "failed" ? "Not saved. Your words are still here." : last ? `Last saved ${last.time}` : ""}
        </span>
        <Button size="sm" variant="primary" disabled={state === "saving" || draft.text.trim() === ""} onClick={() => void save()}>
          Save
        </Button>
      </div>
      <div style={{ borderTop: "1px solid var(--line-1)", paddingTop: "var(--space-2)" }}>
        <Button size="sm" variant="secondary" onClick={() => (shown ? setShown(null) : void show())}>
          {shown ? "Hide entries" : "Show entries"}
        </Button>
      </div>
      {shown === "failed" && <p style={quiet}>Entries could not be read. Hide them and try again.</p>}
      {shown && shown !== "failed" && (
        <>
          <div style={row}>
            <Button size="sm" variant="secondary" disabled={!shown.before} onClick={() => void show(shown.before ?? undefined)}>Earlier</Button>
            <span style={{ fontWeight: 600 }}>{dayName(shown.day)}</span>
            <Button size="sm" variant="secondary" disabled={!shown.after} onClick={() => void show(shown.after ?? undefined)}>Later</Button>
          </div>
          {shown.entries.length === 0 && <p style={quiet}>No entries on this day yet.</p>}
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {shown.entries.map((entry, at) => (
              <li key={at} style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr)", gap: "var(--space-2)", padding: "var(--space-2) 0", borderBottom: "1px solid var(--line-1)" }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-sm)", color: "var(--fg-3)" }}>{entry.time}</span>
                <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{entry.words}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
