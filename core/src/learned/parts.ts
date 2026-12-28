// Deterministic draft splitter. Stable part ids and exact offsets into the draft.

export interface DraftPart {
  id: string;
  text: string;
  start: number;
  end: number;
}

function trimSpan(text: string, start: number, end: number): { start: number; end: number } {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return { start: s, end: e };
}

export function splitDraftParts(rawText: string): DraftPart[] {
  const text = String(rawText ?? "");
  const spans: Array<{ start: number; end: number }> = [];
  let chunkStart = 0;
  const push = (start: number, end: number): void => {
    const span = trimSpan(text, start, end);
    if (span.end > span.start) spans.push(span);
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      push(chunkStart, i);
      chunkStart = i + 1;
      continue;
    }
    if (ch === "." || ch === "!" || ch === "?" || ch === ";") {
      const next = text[i + 1];
      if (next === undefined || /\s/.test(next)) {
        // Keep decimal numbers such as 2.5 whole.
        if (ch === "." && /\d/.test(text[i - 1] ?? "") && /\d/.test(next ?? "")) continue;
        push(chunkStart, i + 1);
        chunkStart = i + 1;
      }
    }
  }
  push(chunkStart, text.length);
  return spans.map((span, index) => ({
    id: `p${index + 1}`,
    text: text.slice(span.start, span.end),
    start: span.start,
    end: span.end,
  }));
}

export function partContentHash(text: string): string {
  const value = String(text ?? "").trim().replace(/\r\n/g, "\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv1a-${h.toString(16).padStart(8, "0")}`;
}
