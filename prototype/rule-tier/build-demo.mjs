// Tiny generator for the throwaway self-contained rule-tier logic demo.
// Bundles the pure .mjs modules and rubric snapshot into one double-clickable HTML file.
// No production tooling and no third-party dependencies.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const MODULES = [
  { id: "./rubric-snapshot.json", file: "rubric-snapshot.json", json: true },
  { id: "./signals.mjs", file: "signals.mjs" },
  { id: "./rubric.mjs", file: "rubric.mjs" },
  { id: "./lexicon.mjs", file: "lexicon.mjs" },
  { id: "./detectors.mjs", file: "detectors.mjs" },
  { id: "./rule-tier.mjs", file: "rule-tier.mjs" },
];

function transformModule(source) {
  let out = source;
  const exports = new Set();
  const importRe = /^import\s+([\s\S]*?)\s+from\s+["']([^"']+)["'](?:\s+with\s+\{[^}]*\})?;?/gm;
  out = out.replace(importRe, (_, clause, spec) => {
    const c = clause.trim();
    if (c.startsWith("* as ")) {
      return `const ${c.slice(5).trim()} = __require(${JSON.stringify(spec)});`;
    }
    if (c.startsWith("{")) {
      const inner = c.slice(1, -1).trim();
      const bindings = inner.split(",").map((s) => s.trim()).filter(Boolean).map((item) => {
        const m = /^(\w+)\s+as\s+(\w+)$/.exec(item);
        return m ? `${m[1]}: ${m[2]}` : item;
      }).join(", ");
      return `const { ${bindings} } = __require(${JSON.stringify(spec)});`;
    }
    return `const ${c} = __require(${JSON.stringify(spec)});`;
  });
  out = out.replace(/\bexport\s+(const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g, (_, kind, name) => {
    exports.add(name);
    return `${kind} ${name}`;
  });
  out = out.replace(/\bexport\s*\{([^}]*)\};?/g, (_, list) => {
    for (const item of list.split(",")) {
      const t = item.trim();
      if (!t) continue;
      const m = /^(\w+)\s+as\s+(\w+)$/.exec(t);
      exports.add(m ? `${m[2]}: ${m[1]}` : t);
    }
    return "";
  });
  return `${out}\nreturn { ${[...exports].join(", ")} };`;
}

function buildLogicSource() {
  const parts = [];
  for (const mod of MODULES) {
    const raw = readFileSync(resolve(HERE, mod.file), "utf8");
    const body = mod.json ? `return ${raw};` : transformModule(raw);
    parts.push(`  ${JSON.stringify(mod.id)}: function () {\n${body}\n  }`);
  }
  return `(function () {
  const __defs = {
${parts.join(",\n")}
  };
  const __cache = Object.create(null);
  function __require(id) {
    if (!(id in __defs)) throw new Error("unknown bundled module: " + id);
    if (!(id in __cache)) __cache[id] = __defs[id](__require);
    return __cache[id];
  }
  const api = __require("./rule-tier.mjs");
  window.RuleTierDemo = {
    analyzeLayered: api.analyzeLayered,
    DETAIL_KEYS: api.DETAIL_KEYS,
    LABEL_KEYS: api.LABEL_KEYS,
    ALL_LEAVES: api.ALL_LEAVES,
    TOP_WEIGHTS: api.TOP_WEIGHTS,
    RUBRIC_VERSION: api.RUBRIC_VERSION,
  };
})();`;
}

const logic = buildLogicSource();

// Smoke-test the generated bundle before writing the HTML.
{
  const prevWindow = globalThis.window;
  globalThis.window = {};
  try {
    new Function(logic)();
    const out = globalThis.window.RuleTierDemo.analyzeLayered("Fix the product search on the Bean & Leaf shop page.");
    if (out.score !== 13 || out.tops.context !== 10) {
      throw new Error(`bundle smoke test failed: ${JSON.stringify(out.tops)} score ${out.score}`);
    }
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rule-tier logic demo (throwaway prototype)</title>
<style>
  :root { color-scheme: light dark; }
  body { font-family: system-ui, -apple-system, sans-serif; margin: 0 auto; max-width: 1120px; padding: 16px 20px 48px; line-height: 1.4; }
  .throwaway { border: 2px dashed #b45309; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; }
  textarea { width: 100%; min-height: 130px; font: 13px/1.45 ui-monospace, monospace; box-sizing: border-box; }
  button, select { font: inherit; padding: 5px 10px; margin: 2px 4px 2px 0; }
  h1 { font-size: 20px; } h2 { font-size: 15px; margin: 18px 0 6px; } h3 { font-size: 13px; margin: 12px 0 4px; }
  .row { display: flex; gap: 16px; flex-wrap: wrap; align-items: flex-start; }
  .card { border: 1px solid #8886; border-radius: 6px; padding: 10px 12px; min-width: 240px; flex: 1; }
  .big { font-size: 26px; font-weight: 650; }
  .muted { opacity: 0.7; font-size: 12px; }
  .warn { color: #b45309; font-weight: 600; } .bad { color: #b91c1c; font-weight: 600; } .ok { color: #047857; font-weight: 600; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; }
  th, td { border-bottom: 1px solid #8884; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { font-weight: 600; }
  code, pre { font-family: ui-monospace, monospace; }
  pre { font-size: 12px; overflow: auto; padding: 8px; border: 1px solid #8886; border-radius: 6px; max-height: 380px; }
  .pill { display: inline-block; border: 1px solid #8888; border-radius: 999px; padding: 1px 7px; margin: 2px 4px 2px 0; font-size: 12px; }
  .heat { font-variant-numeric: tabular-nums; }
</style>
</head>
<body>
<div class="throwaway"><strong>Throwaway prototype.</strong> Deterministic layered rule tier. Free, instant, no model calls, no network, no persistence. Generated from the pure <code>.mjs</code> modules by <code>build-demo.mjs</code>.</div>
<h1>Rule-tier logic demo</h1>
<p class="muted">Type a draft or load a sample. The full layered state updates locally in this page.</p>
<div>
  <select id="samples"></select>
  <button id="analyze">Analyze</button>
  <button id="clear">Clear</button>
</div>
<textarea id="input" spellcheck="false"></textarea>
<div id="summary" class="row" style="margin-top:12px;"></div>
<h2>Tops and detail bands</h2>
<div id="scores"></div>
<h2>Detected leaves by bucket</h2>
<div id="labels"></div>
<h2>Ranked missing leaves (top 12)</h2>
<div id="missing"></div>
<h2>Lexicon notes and gated matches</h2>
<div id="lexicon"></div>
<h2>Evidence</h2>
<div id="evidence"></div>
<h2>Guards and signals</h2>
<div id="guards"></div>
<h2>Raw layered state</h2>
<details><summary>Show JSON</summary><pre id="raw"></pre></details>
<script>
${logic}
</script>
<script>
(function () {
  const api = window.RuleTierDemo;
  const SAMPLE = {
    "A-vague: Fix product search": "Fix the product search on the Bean & Leaf shop page.",
    "A-partial: search requirements": "Fix the product search on the Bean & Leaf shop page. Search product names and SKUs (article numbers such as SKU-4471), never product descriptions. Make matching accent-insensitive so \\"cafe\\" finds Café Crème Beans and \\"creme\\" finds both Crème products. Keep results sorted by popularity. When nothing matches, show \\"No products match '<query>'\\" with the query the user typed, and a \\"Clear search\\" button that clears the input and restores the full list.",
    "Cascade: answers-amend": "Add amend and delete controls to every recorded answer in the Q&A history. Amending reopens the question with the old answer prefilled; deleting removes the decision, so the question becomes open again and leaves the Q&A context. Nothing runs automatically afterwards; the next review or rewrite consumes the amended context.",
    "Cascade: delegation-strong": "Add a task catalog to the panel: the drop-down lists this workspace's tasks newest first with title and age; picking one resumes the draft, its Q&A and the latest rewrite; a New task entry starts with an empty Q&A. Data store, protocol and test coverage are yours to choose; answer validation must keep checking the draft id.",
    "Secret hard-block sample": "Deploy with api_key = sk-abcdefghijklmnopqrstuvwxyz123456"
  };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  const select = $("samples");
  for (const name of Object.keys(SAMPLE)) {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = name;
    select.appendChild(opt);
  }
  const input = $("input");

  function render() {
    const map = api.analyzeLayered(input.value);
    const statusClass = map.hardBlock ? "bad" : map.shouldClarify ? "warn" : "ok";
    const statusText = map.hardBlock ? "hard block (secret)" : map.shouldClarify ? "clarify" : "clear";
    $("summary").innerHTML =
      '<div class="card"><div class="muted">Weighted score</div><div class="big">' + map.score + ' / 100</div>' +
      '<div>Level: <strong>' + esc(map.level) + '</strong></div>' +
      '<div>Decision: <span class="' + statusClass + '">' + statusText + '</span></div>' +
      '<div class="muted">' + esc(map.promptHash) + ' · rubric ' + esc(map.rubricVersion) + '</div></div>' +
      '<div class="card"><div class="muted">Tops (25 / 50 / 25)</div>' +
      ['context', 'changeReq', 'successCriterions'].map((k) => '<div><strong>' + k + '</strong>: ' + map.tops[k] + ' <span class="muted">(weight ' + api.TOP_WEIGHTS[k] + ')</span></div>').join("") +
      '<div class="muted">score = round((context + 2*changeReq + successCriterions) * 1.25)</div></div>';

    const detailRows = Object.entries(map.details).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td class="heat">' + v + '</td><td class="heat">' + (map.leafCounts[k] ?? "-") + '</td></tr>').join("");
    $("scores").innerHTML = '<table><thead><tr><th>Detail</th><th>Band</th><th>Leaf count</th></tr></thead><tbody>' + detailRows + '</tbody></table>';

    const labelBlocks = api.LABEL_KEYS.map((bucket) => {
      const labels = map.labels[bucket] || [];
      return '<h3>' + esc(bucket) + ' (' + labels.length + ')</h3>' + (labels.length ? labels.map((l) => '<span class="pill">' + esc(l) + '</span>').join("") : '<span class="muted">none</span>');
    }).join("");
    $("labels").innerHTML = labelBlocks;

    const missingRows = map.missing.slice(0, 12).map((m) => '<tr><td>' + m.rank + '</td><td>' + esc(m.detail) + '</td><td>' + esc(m.leaf) + '</td><td>' + esc(m.top) + '</td><td class="heat">' + m.topScore + '</td><td class="heat">' + m.detailScore + '</td><td class="heat">' + m.normalizedTop + '</td></tr>').join("");
    $("missing").innerHTML = '<table><thead><tr><th>#</th><th>Detail</th><th>Leaf</th><th>Top</th><th>Top score</th><th>Detail score</th><th>Norm top</th></tr></thead><tbody>' + missingRows + '</tbody></table>' +
      '<div class="muted">' + map.missing.length + ' missing non-conditional leaves. Conditional leaves are stated-only and never suggested.</div>';

    const notes = map.lexiconNotes.length
      ? map.lexiconNotes.map((n) => '<tr><td>' + esc(n.rule) + '</td><td>' + esc(n.category) + '</td><td>' + esc(n.detail) + '</td><td>' + esc(n.leaf) + '</td><td>' + esc(n.matched) + '</td><td>' + esc(n.message) + '</td></tr>').join("")
      : '<tr><td colspan="6" class="muted">No lexicon note fired: every matched shadowed leaf is detected, or no entry matched.</td></tr>';
    const matches = map.lexicon.matches.length
      ? map.lexicon.matches.map((m) => '<tr><td>' + esc(m.phrase) + '</td><td>' + esc(m.matched) + '</td><td>' + esc(m.detail) + '</td><td>' + esc(m.leaf) + '</td><td>' + (m.detected ? "detected (note suppressed)" : "absent (note eligible)") + '</td><td>' + m.absentWhenMatched + '</td></tr>').join("")
      : '<tr><td colspan="6" class="muted">No lexicon entry matched.</td></tr>';
    $("lexicon").innerHTML = '<h3>Emitted notes (' + map.lexiconNotes.length + ')</h3><table><thead><tr><th>Rule</th><th>Category</th><th>Shadow detail</th><th>Shadow leaf</th><th>Match</th><th>Message</th></tr></thead><tbody>' + notes + '</tbody></table>' +
      '<h3>Lexicon matches (' + map.lexicon.matches.length + ', suppressed ' + map.lexicon.suppressed + ')</h3><table><thead><tr><th>Phrase</th><th>Match</th><th>Detail</th><th>Leaf</th><th>Gate</th><th>AbsentWhen matched</th></tr></thead><tbody>' + matches + '</tbody></table>';

    const evRows = map.evidence.map((e) => '<tr><td>' + esc(e.detail) + '</td><td>' + esc(e.label) + '</td><td>' + esc(e.signal) + '</td><td>' + esc(e.matched) + '</td><td class="heat">' + e.span.start + '–' + e.span.end + '</td></tr>').join("");
    $("evidence").innerHTML = '<table><thead><tr><th>Detail</th><th>Leaf</th><th>Signal</th><th>Matched</th><th>Span</th></tr></thead><tbody>' + evRows + '</tbody></table>';

    $("guards").innerHTML = '<pre>' + esc(JSON.stringify({ guards: map.guards, signals: map.signals, findings: map.findings }, null, 2)) + '</pre>';
    $("raw").textContent = JSON.stringify(map, null, 2);
  }

  function loadSelected() {
    input.value = SAMPLE[select.value] || "";
    render();
  }
  select.addEventListener("change", loadSelected);
  $("analyze").addEventListener("click", render);
  $("clear").addEventListener("click", () => { input.value = ""; render(); });
  input.addEventListener("input", render);
  loadSelected();
})();
</script>
</body>
</html>
`;

const outPath = resolve(HERE, "logic-demo.html");
writeFileSync(outPath, html);
console.log(`Wrote ${outPath} (${html.length} bytes)`);
