// Webview script for the Prompt Preflight panel. Plain JS, no build step.
// Message shapes: extension/src/protocol.ts. The host owns the task store (#92),
// so this script keeps no copy of the draft in webview state.
// @ts-check
/** @typedef {import("../src/protocol").HostMessage} HostMessage */
/** @typedef {import("../src/protocol").WebviewMessage} WebviewMessage */
(function () {
  // Must equal PROTOCOL_VERSION in extension/src/protocol.ts.
  const PROTOCOL_VERSION = 2;
  // @ts-ignore provided by VS Code
  const vscode = acquireVsCodeApi();
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const ta = /** @type {HTMLTextAreaElement} */ ($("prompt"));
  const hl = $("highlights");

  /** @type {any} */ let analysis = null;
  /** @type {any} */ let quick = null; // { text, review?, error?, loading? }
  /** @type {any} */ let deep = null;
  /** @type {any} */ let improved = null;

  /** @type {any} */ let scoreState = { state: "idle", score: null, text: "" };
  /** @type {any} */ let feedback = null;
  /** @type {any} */ let clipboardTarget = false;
  /** @type {any} */ let sendError = null; // { message, action, actionLabel }
  let sending = false;
  /** @type {{ text: string, error?: string } | null} */ let rewrite = null;
  /** Current task title (#92); null or empty means the ephemeral placeholder. */
  /** @type {string | null} */ let taskTitle = null;
  /** The workspace's task catalog (#92); null until the host posts it. */
  /** @type {any} */ let catalog = null;
  /** The task whose key is being renamed in place (#92), or null. */
  /** @type {string | null} */ let renamingTask = null;
  /** Unsent answers by question id (#15); kept in the webview state across reloads. */
  /** @type {Record<string, { choice?: string, text?: string, skip?: boolean }>} */ let answers = {};
  /** @type {string | null} */ let answerHint = null;
  let submittingAnswers = false;
  /** The history entry whose amend card is open, its lazy-loaded options, and its last error (#98). */
  /** @type {string | null} */ let editingAnswer = null;
  /** @type {any} */ let amendCard = null;
  /** @type {string | null} */ let amendHint = null;
  const DIMS = [["target", "Target"], ["action", "Action"], ["scope", "Scope"], ["done", "Success criteria"]];
  /** The three tops the layered rubric displays with a model score (rubric v3). */
  const TOPS = [["context", "Context"], ["changeReq", "Change"], ["successCriterions", "Criterions"]];
  const RANK = { error: 0, warning: 1, info: 2, ai: 3 };
  /** Local notes and highlights wait until the draft has this many words (#86). */
  const MIN_WORDS = 4;

  const esc = (/** @type {string} */ s) =>
    s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] || c);

  function autosize() {
    // "auto" shrinks the box for a moment; keep the scroll position so a long draft does not jump (#86).
    const page = document.scrollingElement;
    const y = page ? page.scrollTop : 0;
    ta.style.height = "auto";
    ta.style.height = Math.max(160, ta.scrollHeight + 2) + "px";
    if (page) page.scrollTop = y;
  }

  const words = (/** @type {string} */ s) => s.trim().split(/\s+/).filter(Boolean).length;

  /**
   * Moves a range found in one text to the current text (#86): ranges before the edit stay,
   * ranges after it shift, a range the edit touched is dropped (null).
   */
  function remap(/** @type {{start:number,end:number}} */ range, /** @type {string} */ from, /** @type {string} */ to) {
    if (from === to) return range;
    const max = Math.min(from.length, to.length);
    let p = 0;
    while (p < max && from[p] === to[p]) p++;
    let s = 0;
    while (s < max - p && from[from.length - 1 - s] === to[to.length - 1 - s]) s++;
    if (range.end <= p) return range;
    const d = to.length - from.length;
    return range.start >= from.length - s ? { start: range.start + d, end: range.end + d } : null;
  }

  /** @type {WeakMap<Element, string>} */ const shown = new WeakMap();
  /**
   * Replaces an element's HTML only when it changed, so a keystroke or host message keeps
   * focus, caret and open details (#86). Returns whether it replaced the HTML.
   */
  function setHtml(/** @type {Element} */ el, /** @type {string} */ html) {
    if (shown.get(el) === html) return false;
    shown.set(el, html);
    const open = [...el.querySelectorAll("details")].map((d) => d.open);
    el.innerHTML = html;
    el.querySelectorAll("details").forEach((d, n) => { if (open[n]) d.open = true; });
    return true;
  }

  /** Non-overlapping highlight ranges; rule findings win over model notes. */
  function marks() {
    const text = ta.value;
    const cands = [];
    // The last notes stay, moved with the edit, until the pause brings new ones (#86).
    const add = (/** @type {any} */ range, /** @type {string} */ from, /** @type {string} */ cls, /** @type {string} */ title) => {
      const r = range && remap(range, from, text);
      if (r) cands.push({ ...r, cls, title });
    };
    if (analysis && words(text) >= MIN_WORDS) {
      for (const f of analysis.analysis.findings) add(f.range, analysis.text, f.severity, f.message);
    }
    for (const r of [quick, deep]) {
      if (!r || !r.review) continue;
      for (const i of r.review.issues) {
        if (i.range && i.range.end - i.range.start < text.length * 0.6) add(i.range, r.text, "ai", i.problem);
      }
    }
    cands.sort((a, b) => RANK[a.cls] - RANK[b.cls]);
    const out = [];
    for (const c of cands) if (!out.some((o) => c.start < o.end && o.start < c.end)) out.push(c);
    return out.sort((a, b) => a.start - b.start);
  }

  function renderHighlights() {
    const text = ta.value;
    let html = "";
    let pos = 0;
    for (const m of marks()) {
      html += esc(text.slice(pos, m.start)) + `<mark class="${m.cls}">${esc(text.slice(m.start, m.end))}</mark>`;
      pos = m.end;
    }
    html += esc(text.slice(pos));
    if (text.endsWith("\n") || !text) html += " ";
    setHtml(hl, html);
  }

  function select(/** @type {{start:number,end:number}} */ r) {
    ta.focus();
    ta.setSelectionRange(r.start, r.end);
  }

  function renderAnalysis() {
    const empty = !ta.value.trim();
    // Below MIN_WORDS the draft is still forming: no notes yet (#86). Above it the last notes stay until the pause.
    const ready = words(ta.value) >= MIN_WORDS;
    const a = analysis && ready ? analysis.analysis : null;
    const fill = $("fill");
    const score = scoreState.text === ta.value && scoreState.state === "scored" ? scoreState.score : null;
    fill.style.width = score ? score.score + "%" : "0%";
    fill.className = "fill " + (score ? score.level : "");
    fill.parentElement.hidden = !score;
    const localCount = a ? a.findings.filter(f => f.severity !== "info").length : 0;
    $("level").textContent = score ? `Model specification estimate · ${score.score}/100` : empty ? "Local checks · Start typing" : !ready ? "Local checks · Keep typing" : a ? `Local checks · ${localCount ? localCount + " suggestions" : "No warnings found"}` : "Local checks · Checking…";
    setHtml($("dims"), !score ? (a ? DIMS.map(([k, label]) => {
      const needsDetail = a.findings.some(f => f.category === k);
      return `<span class="dim ${needsDetail ? "mid" : "ok"}" title="Local heuristic: ${needsDetail ? "check the notes" : "no warning detected"}">${label}${needsDetail ? " · Check" : ""}</span>`;
    }).join("") : "") : TOPS.map(([k, label]) => {
      const v = score.dimensions[k] ?? 0;
      return `<span class="dim ${v >= 15 ? "ok" : v >= 10 ? "mid" : "bad"}" title="${label}: ${v}/20">${label} ${v}</span>`;
    }).join(""));
    const advice = feedback && ready ? feedback.feedback : null;

    const qs = $("questions");
    qs.hidden = !advice || advice.questions.length === 0;
    setHtml(/** @type {HTMLElement} */ (qs.querySelector("ul")), advice ? advice.questions.map((q) => `<li>${md(q)}</li>`).join("") : "");

    const fs = $("findings");
    const fList = /** @type {HTMLElement} */ (fs.querySelector("ul"));
    // one line per message; the first occurrence is the click target
    const seen = new Set();
    const findings = (advice ? advice.findings : []).filter((f) => !seen.has(f.message) && seen.add(f.message));
    fs.hidden = findings.length === 0;
    setHtml(fList, findings.map((f, n) => `<li class="finding ${f.severity}"><span class="dot"></span>`
      + (f.range ? `<button class="feedback-link" data-n="${n}" title="Show in prompt">${esc(f.message)}</button>` : `<span>${esc(f.message)}</span>`) + "</li>").join(""));
    fList.querySelectorAll("button[data-n]").forEach((button) => {
      const f = findings[Number(/** @type {HTMLElement} */ (button).dataset.n)];
      /** @type {HTMLElement} */ (button).onclick = () => {
        const r = remap(f.range, feedback.text, ta.value);
        if (r) select(r);
      };
    });

    const send = /** @type {HTMLButtonElement} */ ($("send"));
    send.disabled = empty || sending;
    send.textContent = sending ? (clipboardTarget ? "Copying…" : "Sending…") : clipboardTarget ? "Copy for coding agent" : "Take off";
    send.title = clipboardTarget ? "Copy and clear the draft (Cmd/Ctrl+Enter)" : "Send and clear the draft (Cmd/Ctrl+Enter)";
    // A running deep review or rewrite belongs to the draft, not its text (#99).
    /** @type {HTMLButtonElement} */ ($("deep")).disabled = empty || sending || !!deep?.loading || !!(rewrite && !rewrite.error);
    /** @type {HTMLButtonElement} */ ($("copy")).disabled = empty || sending;
  }

  /** Inline `code` only. */
  function md(/** @type {string} */ s) {
    return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  /** Opens a review section; returns its body, or null when the section is hidden or still loading. */
  function openSection(/** @type {string} */ id, /** @type {any} */ r, dimWhenEdited = true) {
    const sec = $(id);
    const body = /** @type {HTMLElement} */ (sec.querySelector(".body"));
    sec.hidden = !r;
    if (!r) return null;
    sec.classList.toggle("stale", dimWhenEdited && r.text !== ta.value);
    if (!r.loading) return body;
    setHtml(body, `<p class="muted" role="status">Reviewing draft…</p>`);
    return null;
  }

  function issuesHtml(/** @type {any[]} */ issues, /** @type {boolean} */ current) {
    return issues.length ? "<ul>" + issues.map((i, n) => {
      const problem = `<b>${esc(i.problem)}</b>`;
      const label = i.range && current ? `<button class="feedback-link" data-n="${n}" title="Show in prompt">${problem}</button>` : problem;
      return `<li class="issue">${label}<br><span class="muted">${esc(i.suggestion)}</span></li>`;
    }).join("") + "</ul>" : "";
  }

  function listHtml(/** @type {string} */ title, /** @type {string[]} */ items) {
    return items.length ? `<h4>${title}</h4><ul>` + items.map((s) => `<li>${md(s)}</li>`).join("") + "</ul>" : "";
  }

  function usageHtml(/** @type {any} */ u) {
    u = u || { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    return `<p class="usage">${u.inputTokens + u.outputTokens} tokens · $${u.costUsd.toFixed(4)}</p>`;
  }

  function bindIssues(/** @type {HTMLElement} */ body, /** @type {any[]} */ issues) {
    body.querySelectorAll("button[data-n]").forEach((button) => {
      const i = issues[Number(/** @type {HTMLElement} */ (button).dataset.n)];
      /** @type {HTMLElement} */ (button).onclick = () => select(i.range);
    });
  }

  function age(/** @type {string} */ iso) {
    const min = Math.floor((Date.now() - Date.parse(iso)) / 60000);
    if (!(min >= 1)) return "just now";
    return min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`;
  }

  /** "Session context" (#47): one row per context source, closed by default. */
  function manifestHtml(/** @type {any} */ m) {
    if (!m) return "";
    const rows = m.rows.map((/** @type {any} */ r) => {
      const status = r.status === "left out" ? `left out: ${esc(r.reason || "")}` : `${r.tokens} tokens${r.status === "cut" ? ", cut" : ""}`;
      const facts = r.facts.length ? `<br><span class="muted">${r.facts.map(esc).join("<br>")}</span>` : "";
      return `<li>${esc(r.label)} <span class="muted">(${status})</span>${facts}</li>`;
    }).join("");
    return `<details class="manifest"><summary>Session context (${m.totalTokens} of ${m.budget} tokens)</summary><ul>${rows}</ul></details>`;
  }

  function renderQuick(/** @type {any} */ r) {
    const body = openSection("quick", r);
    if (!body) return;
    if (r.error) {
      setHtml(body, `<p class="error-text">${esc(r.error)}</p>`
        + (r.action && r.action !== "dismiss" ? `<button id="quickAction" class="secondary">${esc(r.actionLabel || "")}</button>` : ""));
      const action = body.querySelector("#quickAction");
      if (action) /** @type {HTMLElement} */ (action).onclick = () => vscode.postMessage({ type: "feedbackAction", action: r.action });
      return;
    }
    const rv = r.review;
    setHtml(body, (rv.issues.length ? "" : `<p class="muted">No further issues found.</p>`) + issuesHtml(rv.issues, r.text === ta.value) + usageHtml(rv.usage));
    bindIssues(body, rv.issues);
  }

  /** One question card (#15): its options, an own answer and Skip. Disabled while the review is stale. */
  function cardHtml(/** @type {any} */ q, /** @type {boolean} */ enabled) {
    const off = enabled ? "" : " disabled";
    const name = esc(`q-${q.id}`);
    const radio = (/** @type {string} */ value, /** @type {string} */ label) =>
      `<label class="opt"><input type="radio" name="${name}" value="${value}"${off}> ${label}</label>`;
    return `<div class="qcard" data-id="${esc(q.id)}"><p>${md(q.question)}${q.why ? `<br><span class="muted">${esc(q.why)}</span>` : ""}`
      + (q.optionsFrom === "workspace" ? `<br><span class="muted">Options found in your workspace</span>` : "") + "</p>"
      + q.options.map((/** @type {string} */ o, /** @type {number} */ n) => radio(String(n), md(o))).join("")
      + radio("own", "Own answer:")
      + `<input type="text" class="own" maxlength="2000" aria-label="Own answer"${off}>`
      + `<label class="opt"><input type="checkbox" class="skip"${off}> Skip</label></div>`;
  }

  function saveState() {
    vscode.setState({ answers });
  }

  /** The reopen of one recorded answer (#98): the options with the old choice prefilled and an own Submit. */
  function amendCardHtml() {
    const a = amendCard;
    const opt = (/** @type {string} */ value, /** @type {string} */ label, /** @type {boolean} */ checked) =>
      `<label class="opt"><input type="radio" name="amend" value="${value}"${checked ? " checked" : ""}> ${label}</label>`;
    const ownChecked = !!a.answer && a.answer.option === undefined;
    return `<div class="qcard amend" data-id="${esc(a.questionId)}"><p>${md(a.question)}${a.why ? `<br><span class="muted">${esc(a.why)}</span>` : ""}`
      + (a.optionsFrom === "workspace" ? `<br><span class="muted">Options found in your workspace</span>` : "") + "</p>"
      + a.options.map((/** @type {string} */ o, /** @type {number} */ n) => opt(String(n), md(o), !!a.answer && a.answer.option === n)).join("")
      + opt("own", "Own answer:", ownChecked)
      + `<input type="text" class="own" maxlength="2000" aria-label="Own answer" value="${ownChecked ? esc(a.answer.text) : ""}">`
      + `<label class="opt"><input type="checkbox" class="skip"> Skip</label></div>`
      + `<div class="answer-actions"><button id="submitAmend">Submit</button></div>`
      + (amendHint ? `<p class="error-text" role="status">${esc(amendHint)}</p>` : "");
  }

  /** The answers message for C4: skip, own text, or the chosen option; untouched questions stay open. */
  function collectAnswers(/** @type {any[]} */ questions) {
    /** @type {any[]} */ const list = [];
    for (const q of questions) {
      const a = answers[q.id];
      if (!a) continue;
      if (a.skip) list.push({ id: q.id, skip: true });
      else if (a.choice === "own" && a.text?.trim()) list.push({ id: q.id, text: a.text.trim() });
      else if (a.choice !== undefined && a.choice !== "own") list.push({ id: q.id, text: q.options[Number(a.choice)], option: Number(a.choice) });
    }
    return list;
  }

  /** Answers live outside the HTML, so typing an answer never forces a rebuild (#86); fresh cards get them here. */
  function bindCards(/** @type {HTMLElement} */ body, /** @type {boolean} */ fresh) {
    body.querySelectorAll(".qcard:not(.amend)").forEach((card) => {
      const id = /** @type {string} */ (/** @type {HTMLElement} */ (card).dataset.id);
      if (fresh) {
        const a = answers[id] || {};
        card.querySelectorAll('input[type="radio"]').forEach((input) => { /** @type {HTMLInputElement} */ (input).checked = a.choice === /** @type {HTMLInputElement} */ (input).value; });
        /** @type {HTMLInputElement} */ (card.querySelector(".own")).value = a.text || "";
        /** @type {HTMLInputElement} */ (card.querySelector(".skip")).checked = !!a.skip;
      }
      const update = (/** @type {object} */ change) => { answers[id] = { ...answers[id], ...change }; saveState(); };
      card.querySelectorAll('input[type="radio"]').forEach((input) => {
        /** @type {HTMLInputElement} */ (input).onchange = () => update({ choice: /** @type {HTMLInputElement} */ (input).value });
      });
      const own = /** @type {HTMLInputElement} */ (card.querySelector(".own"));
      own.oninput = () => {
        /** @type {HTMLInputElement} */ (card.querySelector('input[value="own"]')).checked = true;
        update({ choice: "own", text: own.value });
      };
      const skip = /** @type {HTMLInputElement} */ (card.querySelector(".skip"));
      skip.onchange = () => update({ skip: skip.checked });
    });
  }

  /** The hover controls of the history rows (#98) and the inline amend card with its Submit. */
  function bindQaHistory(/** @type {HTMLElement} */ body, /** @type {any} */ r) {
    body.querySelectorAll(".qa-item").forEach((li) => {
      const item = /** @type {HTMLElement} */ (li);
      if (item.classList.contains("editing")) return;
      const id = item.dataset.id;
      const pen = item.querySelector(".qa-amend");
      if (pen) /** @type {HTMLElement} */ (pen).onclick = () => vscode.postMessage({ type: "amendOptions", draftId: r.draftId, questionId: id });
      const cross = item.querySelector(".qa-cross");
      if (cross) /** @type {HTMLElement} */ (cross).onclick = () => vscode.postMessage({ type: "deleteAnswer", draftId: r.draftId, questionId: id });
    });
    const amend = body.querySelector(".qcard.amend");
    if (!amend || !amendCard) return;
    const card = /** @type {HTMLElement} */ (amend);
    card.querySelectorAll('input[type="radio"]').forEach((input) => {
      /** @type {HTMLInputElement} */ (input).onchange = () => {
        if (/** @type {HTMLInputElement} */ (input).value !== "own") {
          /** @type {HTMLInputElement} */ (card.querySelector(".own")).value = "";
        }
      };
    });
    const own = /** @type {HTMLInputElement} */ (card.querySelector(".own"));
    own.oninput = () => {
      /** @type {HTMLInputElement} */ (card.querySelector('input[value="own"]')).checked = true;
    };
    const submit = body.querySelector("#submitAmend");
    if (submit) /** @type {HTMLElement} */ (submit).onclick = () => {
      const choice = card.querySelector('input[type="radio"]:checked');
      const skip = /** @type {HTMLInputElement} */ (card.querySelector(".skip")).checked;
      let entry = null;
      if (skip) entry = { skip: true };
      else if (choice && choice.value === "own" && own.value.trim()) entry = { text: own.value.trim() };
      else if (choice && choice.value !== "own") entry = { text: amendCard.options[Number(choice.value)], option: Number(choice.value) };
      if (!entry) {
        amendHint = "Answer or skip at least one option.";
        render();
        return;
      }
      // Optimistic close: the host confirms through the refreshed history, and a rejection reopens the card.
      editingAnswer = null;
      amendHint = null;
      vscode.postMessage({ type: "amendAnswer", draftId: r.draftId, questionId: card.dataset.id, ...entry });
      render();
    };
  }

  /** The deep review from its C5 view (#47). After edits it stays usable, with a note (#99). */
  function renderDeep(/** @type {any} */ r) {
    const body = openSection("deepOut", r, false);
    if (!body) return;
    const v = r.view;
    if (v.error) {
      setHtml(body, `<p class="error-text">${esc(v.error.message)}</p>`
        + (v.error.action === "dismiss" ? "" : `<button id="deepAction" class="secondary">${esc(v.error.actionLabel)}</button>`));
      const action = body.querySelector("#deepAction");
      if (action) /** @type {HTMLElement} */ (action).onclick = () => vscode.postMessage({ type: "feedbackAction", action: v.error.action });
      return;
    }
    // Issue links select quoted text, so they need the reviewed text; everything else stays usable (#99).
    const current = r.text === ta.value && v.state !== "stale";
    let html = v.madeAt ? `<p class="muted">Reviewed ${age(v.madeAt)}${current ? "" : " · the draft changed since"}</p>` : "";
    if (!v.issues.length && !v.openQuestions.length) html += `<p class="muted">No further issues found.</p>`;
    html += issuesHtml(v.issues, current);
    const busy = !!rewrite && !rewrite.error;
    const error = rewrite?.error;
    const improveButton = `<button id="improve" class="secondary">${error ? "Retry" : "Improve prompt"}</button>`;
    if (v.openQuestions.length) {
      html += "<h4>Questions</h4>" + v.openQuestions.map((/** @type {any} */ q) => cardHtml(q, v.actionable)).join("");
      if (v.actionable && answerHint) html += `<p class="error-text" role="status">${esc(answerHint)}</p>`;
      if (v.actionable && !busy) html += `<div class="answer-actions"><button id="submitAnswers"${submittingAnswers ? " disabled" : ""}>Submit answers</button></div>`;
    }
    if (v.qaHistory.length) {
      html += "<h4>Q&amp;A so far</h4><ul>" + v.qaHistory.map((/** @type {any} */ i) => {
        // The amend card of the edited entry reopens the recorded question inline (#98).
        if (i.id === editingAnswer && amendCard) return `<li class="qa-item editing">${amendCardHtml()}</li>`;
        const controls = v.actionable
          ? `<span class="qa-actions"><button class="qa-amend" title="Amend answer" aria-label="Amend answer">✎</button>`
            + `<button class="qa-cross" title="Delete answer" aria-label="Delete answer">×</button></span>`
          : "";
        return `<li class="qa-item" data-id="${esc(i.id)}">${md(i.question)} → ${i.skipped ? `<span class="muted">skipped</span>` : esc(i.answer || "")}${controls}</li>`;
      }).join("") + "</ul>";
      if (amendHint && !(editingAnswer && amendCard)) html += `<p class="error-text" role="status">${esc(amendHint)}</p>`;
    }
    html += listHtml("Assumptions", v.assumptions);
    if (improved && !busy) {
      html += `<h4>Improved prompt</h4><pre class="improved">${esc(improved.improved)}</pre>
        <p class="muted">Text in [brackets] is for you to fill in.${improved.text === ta.value ? "" : " Written before your latest edits."}</p>
        <button id="useImproved" class="secondary">Use this prompt</button>`;
      // After edits, Improve can rewrite the new text (#99).
      if (improved.text !== ta.value && v.canImprove) html += improveButton;
    }
    else if (v.canImprove) {
      if (busy) html += `<p class="muted" role="status">Writing suggested prompt…</p>`;
      else {
        if (error) {
          html += `<p class="error-text" role="status">${esc(error)}</p>`
            + (rewrite.action && rewrite.action !== "dismiss" ? `<button id="rewriteAction" class="secondary">${esc(rewrite.actionLabel || "")}</button>` : "");
        }
        html += improveButton;
      }
    }
    html += manifestHtml(v.manifest) + usageHtml(r.usage);
    const fresh = setHtml(body, html);
    bindIssues(body, v.issues);
    bindCards(body, fresh);
    bindQaHistory(body, r);
    const submit = body.querySelector("#submitAnswers");
    if (submit) /** @type {HTMLElement} */ (submit).onclick = () => {
      const list = collectAnswers(v.openQuestions);
      answerHint = list.length ? null : "Answer or skip at least one question.";
      if (list.length) {
        submittingAnswers = true;
        vscode.postMessage({ type: "answers", draftId: r.draftId, answers: list });
      }
      render();
    };
    const improve = body.querySelector("#improve");
    if (improve) /** @type {HTMLElement} */ (improve).onclick = () => vscode.postMessage({ type: "improve" });
    const rewriteAction = body.querySelector("#rewriteAction");
    if (rewriteAction) /** @type {HTMLElement} */ (rewriteAction).onclick = () => vscode.postMessage({ type: "feedbackAction", action: rewrite.action });
    const use = body.querySelector("#useImproved");
    if (use) /** @type {HTMLElement} */ (use).onclick = () => {
      ta.focus();
      vscode.postMessage({ type: "useImproved" });
    };
  }

  function render() {
    autosize();
    renderSendError();
    renderTaskTitle();
    renderTasks();
    renderHighlights();
    renderAnalysis();
    renderQuick(quick);
    renderDeep(deep);
    saveState();
  }

  /** The current task label (#92); hidden for the ephemeral placeholder. */
  function renderTaskTitle() {
    const label = $("taskTitle");
    if (!label) return;
    label.hidden = !taskTitle;
    label.textContent = taskTitle || "";
  }

  /** The task catalog drop-down (#92): New task plus one row per workspace task. */
  function renderTasks() {
    const box = /** @type {HTMLDetailsElement} */ ($("tasks"));
    const list = $("taskList");
    if (!box || !list) return;
    box.hidden = !catalog;
    if (!catalog) { setHtml(list, ""); return; }
    const rows = [`<button class="task-row" id="newTask"><span>New task</span></button>`]
      + catalog.tasks.map((/** @type {any} */ t) => {
        if (renamingTask === t.taskId) {
          return `<div class="task-row renaming" data-id="${esc(t.taskId)}"><input class="task-rename-input" type="text" maxlength="80" value="${esc(t.title)}" aria-label="Task key"></div>`;
        }
        return `<div class="task-row${t.taskId === catalog.current ? " current" : ""}" data-id="${esc(t.taskId)}">`
          + `<button class="task-open"><span class="name">${esc(t.title)}</span><span class="age">${esc(age(new Date(t.updatedAt).toISOString()))}</span></button>`
          + `<button class="task-rename" title="Rename task" aria-label="Rename task">✎</button>`
          + `<button class="task-cross" title="Delete task" aria-label="Delete task">×</button></div>`;
      }).join("");
    const fresh = setHtml(list, rows);
    list.querySelectorAll(".task-row[data-id]").forEach((row) => {
      const id = /** @type {HTMLElement} */ (row).dataset.id;
      const open = /** @type {HTMLElement} */ (row.querySelector(".task-open"));
      if (open) open.onclick = () => {
        box.open = false;
        vscode.postMessage({ type: "openTask", taskId: id });
      };
      const cross = /** @type {HTMLElement} */ (row.querySelector(".task-cross"));
      if (cross) cross.onclick = () => {
        vscode.postMessage({ type: "deleteTask", taskId: id });
      };
      const pen = /** @type {HTMLElement} */ (row.querySelector(".task-rename"));
      if (pen) pen.onclick = () => {
        renamingTask = id;
        render();
      };
    });
    const renameBox = /** @type {HTMLInputElement} */ (list.querySelector(".task-rename-input"));
    if (renameBox && fresh) {
      const commit = () => {
        if (renamingTask === null) return;
        const title = renameBox.value;
        const id = renamingTask;
        renamingTask = null;
        if (title.trim()) vscode.postMessage({ type: "renameTask", taskId: /** @type {string} */ (id), title });
        render();
      };
      renameBox.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); commit(); }
        else if (ev.key === "Escape") { renamingTask = null; render(); }
      });
      renameBox.addEventListener("blur", commit);
      renameBox.focus();
    }
    const nt = $("newTask");
    if (nt) /** @type {HTMLElement} */ (nt).onclick = () => {
      box.open = false;
      vscode.postMessage({ type: "newTask" });
    };
  }

  ta.addEventListener("input", () => {
    // The improved prompt and a running rewrite belong to the draft, not its text (#99).
    sendError = null;
    $("actionStatus").hidden = true;
    vscode.postMessage({ type: "input", text: ta.value });
    render();
  });
  function announce(/** @type {string} */ text) {
    const status = $("actionStatus");
    status.hidden = false;
    status.textContent = text;
  }
  /** #82: the fail-closed send failure lives in the panel, with its one action. */
  function renderSendError() {
    const box = $("sendError");
    if (!box) return;
    if (!sendError) { box.hidden = true; setHtml(box, ""); return; }
    box.hidden = false;
    setHtml(box, `<p class="error-text">${esc(sendError.message)}</p>`
      + (sendError.action && sendError.action !== "dismiss" ? `<button id="sendErrorAction" class="secondary">${esc(sendError.actionLabel || "")}</button>` : ""));
    const action = box.querySelector("#sendErrorAction");
    if (action) /** @type {HTMLElement} */ (action).onclick = () => vscode.postMessage({ type: "feedbackAction", action: sendError.action });
  }
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.isComposing) {
      e.preventDefault();
      if (!sending && ta.value.trim()) vscode.postMessage({ type: "send" });
    }
  });
  $("send").onclick = () => vscode.postMessage({ type: "send" });
  $("deep").onclick = () => vscode.postMessage({ type: "enhance" });
  $("copy").onclick = () => vscode.postMessage({ type: "copy" });

  window.addEventListener("message", (ev) => {
    const m = /** @type {HostMessage} */ (ev.data);
    switch (m.type) {
      case "analysis":
        if (m.text !== ta.value) break;
        analysis = { text: m.text, analysis: m.analysis };
        if (m.feedback) feedback = { text: m.text, feedback: m.feedback };
        if (!m.text.trim()) feedback = null;
        break;
      case "setText":
        if (m.text !== ta.value) {
          improved = null;
          rewrite = null;
          $("actionStatus").hidden = true;
        }
        ta.value = m.text;
        break;
      case "score":
        if (m.text === ta.value) scoreState = m;
        break;
      case "reviewing":
        if (m.mode === "quick") {
          if (m.text === ta.value) quick = { text: m.text, loading: true };
        }
        else {
          deep = { text: m.text, loading: true };
          improved = null;
          rewrite = null;
        }
        break;
      case "review":
        if (m.text === ta.value && m.mode === "quick") quick = m;
        break;
      case "deepView":
        // After a Submit the old improved prompt lacks the new answers (#89).
        if (submittingAnswers) improved = null;
        deep = m;
        answerHint = null;
        submittingAnswers = false;
        // The history rebuilds from the host state, so an open amend card closes (#98).
        editingAnswer = null;
        amendCard = null;
        amendHint = null;
        // Answers for questions that are no longer open (saved, or from an older review) are dropped.
        answers = Object.fromEntries(Object.entries(answers).filter(([id]) => m.view.openQuestions.some((/** @type {any} */ q) => q.id === id)));
        break;
      case "amendCard":
        // The lazy-loaded options of one recorded question (#98); the card opens in its history row.
        amendCard = m;
        editingAnswer = m.questionId;
        amendHint = null;
        break;
      case "amendRejected":
        if (deep && m.draftId === deep.draftId) {
          editingAnswer = m.questionId;
          amendHint = m.reason === "busy" ? "Still working on the last request. Try again in a moment." : "Your answer could not be saved. Run Deep review again.";
        }
        break;
      case "answersRejected":
        if (deep && m.draftId === deep.draftId) {
          submittingAnswers = false;
          answerHint = m.reason === "busy" ? "Still working on the last request. Try again in a moment." : "Your answers could not be saved. Run Deep review again.";
        }
        break;
      case "reviewCancelled":
        if (m.mode === "quick") quick = null;
        else {
          if (deep?.loading) deep = null;
          rewrite = null;
        }
        break;
      // The rewrite belongs to the draft, not its text: edits since the click do not hide it (#99).
      case "rewriting":
        rewrite = { text: m.text };
        break;
      case "rewriteError":
        rewrite = m;
        break;
      case "improved":
        improved = m;
        rewrite = null;
        break;
      case "sendTarget":
        clipboardTarget = m.target === "clipboard";
        break;
      case "sending":
        sending = m.busy;
        if (sending) $("actionStatus").hidden = true;
        break;
      case "copied":
        announce("Prompt copied.");
        break;
      case "taskTitle":
        taskTitle = m.title;
        break;
      case "taskCatalog":
        catalog = m;
        break;
      case "taskSwitched":
        // The panel switched tasks: drop the previous task's views and state (#92).
        quick = deep = feedback = improved = rewrite = analysis = null;
        answers = {};
        editingAnswer = null;
        amendCard = null;
        amendHint = null;
        scoreState = { state: "idle", score: null, text: "" };
        sendError = null;
        break;
      case "sendFailed":
        sendError = m;
        break;
      case "sent":
        // The task, its draft and its Q&A stay after a handoff (#92).
        sendError = null;
        announce(m.target === "clipboard" ? "Prompt copied." : `Prompt opened in the ${m.agent || "Claude Code"} terminal.`);
        break;
    }
    render();
  });

  const saved = vscode.getState();
  // Unsent answers only; the host owns the draft text in its task store (#92).
  if (saved && saved.answers) answers = saved.answers;
  vscode.postMessage(/** @type {WebviewMessage} */ ({ type: "ready", version: PROTOCOL_VERSION }));
  render();
})();
