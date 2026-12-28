// Shared deterministic draft part splitter for the throwaway learned-tier prototype.
// Splits a draft into stable part IDs with exact spans. Pure: no I/O, no model calls.
//
// Boundaries: a newline, or sentence punctuation (., !, ?, ;) followed by
// whitespace or end of text. This mirrors the splitter the failed draft-map
// prototype used, but returns trimmed parts with exact offsets into the original
// text and stable `pN` IDs. It is deterministic for a given string.

function trimSpan(text, start, end) {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return { start: s, end: e };
}

export function splitDraftParts(rawText) {
  const text = String(rawText ?? "");
  const spans = [];
  let chunkStart = 0;
  const push = (start, end) => {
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

export function partContentHash(text) {
  const value = String(text ?? "").trim().replace(/\r\n/g, "\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv1a-${h.toString(16).padStart(8, "0")}`;
}
