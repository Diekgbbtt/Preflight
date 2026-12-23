// Deterministic mock consumers for the learned-tier prototype.
// These are not live model calls. They make the map's ranked missing leaves drive
// suggestion text, deep-review questions and the targeted improvement trigger so
// a wrong map can disagree with the evaluation gold gaps.
import { FAMILY_NOTES } from "../rule-tier/lexicon.mjs";

export function quickSuggestionItems(map, k = 3) {
  return map.missing.slice(0, k).map((m) => ({
    detail: m.detail,
    leaf: m.leaf,
    rank: m.rank,
    text: `Name the ${m.leaf.toLowerCase()} the draft leaves out.`,
  }));
}

export function deepQuestionItems(map, k = 3) {
  return map.missing.slice(0, k).map((m) => {
    const family = FAMILY_NOTES[`${m.detail}: ${m.leaf.toLowerCase()}`];
    return {
      detail: m.detail,
      leaf: m.leaf,
      rank: m.rank,
      question: family?.ask ? `Can you ${family.ask}?` : `What should the draft state for ${m.leaf.toLowerCase()}?`,
    };
  });
}

export function specificityTriggered(map, triggerLeaves, k = null) {
  const triggers = new Set(triggerLeaves.map((l) => l.trim().toLowerCase()));
  const items = k == null ? map.missing : map.missing.slice(0, k);
  return items.some((m) => triggers.has(m.leaf.trim().toLowerCase()));
}
