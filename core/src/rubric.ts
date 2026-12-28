// The single copy of the layered rubric data (v3): the leaf enums, the band
// tables, the weighted formula and the count cross-check.
// The prompt renders these enums; the parser derives and verifies from them.
// Collected in docs/research/cascade-attribute-collection.md; bands re-derived
// rule-first over the extended classes (plan decision D26).
import type { RubricDetail, RubricDetailDimensions, RubricLabels, RubricTop, RubricTopDimensions } from "./types";

/** One leaf attribute: the canonical label the prompt renders, the validated definition and whether it is stated-only. */
export interface LeafAttribute {
  label: string;
  /** Stated-only: the prompt asks for it when it applies, and absence neither helps nor hurts. */
  conditional?: boolean;
  /** The synonym expressions the prompt lists so the model detects paraphrases as the same leaf. */
  synonyms?: ReadonlyArray<string>;
  /** Validated v4 definition: the role test the leaf applies. */
  definition: string;
  /** Cases, examples and structures where the leaf counts. */
  countWhen: string;
  /** Cases and examples where the leaf does not count. */
  exclude: string;
  /** Decisions against neighbouring leaves. */
  boundaries: string;
  /** Optional targeted guard for a known defect. */
  defectGuard?: string;
}

export const DETAIL_LEAVES: Record<RubricDetail, ReadonlyArray<LeafAttribute>> = {
  systemContext: [
    {
      label: "Affected area",
      definition: "The part names the concrete product area, feature, page, view, form, workflow or user-facing domain construct affected by the change or described as the product context. The named thing is the subject or affected object, not a platform name, example value, message string, code surface or incidental control.",
      countWhen: "A named product feature or area is the subject (product search, account settings form, route board); a named product page is the subject (The Bean & Leaf shop page is part of the Vite web app); or a change request names the product area (Fix the product search on the Bean & Leaf shop page; Update the Bean & Leaf account settings form).",
      exclude: "A bare product or vendor name (Bean & Leaf, Vite); a bare generic noun (page, form, button, field, list) with no product or feature identity; a platform or technology name; a message string or sample value; an incidental anchor (next to the Save button) inside an outcome or conditional sentence; a file path or code location, which is Surface only; a definite page reference such as The page is src/App.tsx, which is Surface only.",
      boundaries: "Fix the product search on the Bean & Leaf shop page counts Affected area only, not Capability, Surface or What changes there. Update the Bean & Leaf account settings form: counts Affected area only, not Capability, Surface or What changes there. The page is src/App.tsx and the search helpers live in src/search.ts counts Surface only, not Affected area. The Bean & Leaf shop page is part of the Vite web app counts Affected area and Platform or environment fact, not Surface.",
      defectGuard: "After a successful save, show an inline \"✓ Saved\" message next to the Save button and remove it after about 3 seconds does not name the changed area. The Bean & Leaf shop page is part of the Vite web app names the page as subject. The Bean & Leaf account settings form names a concrete product form.",
    },
    {
      label: "Source of truth",
      definition: "The part names a concrete authority that settles the requirement: ticket or issue ID, design document, specification, ADR, RFC, benchmark, requirements document or explicit rule reference, and states that the behavior follows, matches or is defined by it.",
      countWhen: "Follow the rules in docs/notes-spec.md; Issue #142 settles the expected behavior; The acceptance rules come from the specification; The benchmark defines the target.",
      exclude: "A code file path named as the place code lives; a test command or test name; a generic mention of documentation with no requirement authority; a statement of current behavior; a platform or framework name.",
      boundaries: "Follow docs/notes-spec.md and add a regression test counts Source of truth, Named test or check and What changes there because it states a concrete test-code change. A stack-trace path or helper path counts Observed problem evidence or Integration point or new-code bound instead. A spec citation does not also count Platform or environment fact.",
    },
    {
      label: "Workflow position",
      definition: "The part states where a runtime or task step sits in a workflow sequence or trigger chain: before, after, once, when, during, at the end of, or between named events or system steps.",
      countWhen: "The check runs after event finishes; The update runs once the entity is saved; Before event starts, the sync validates the field; The step happens between event and the next check.",
      exclude: "UI timing inside a user-interface behavior sentence (after the user leaves a field, after a successful save, when the dialog opens) unless the part separately describes a workflow trigger; human work sequencing (first measure, then optimize) which is Work order; priority grading which is Priority among asks; a finite-state condition or no-result branch, which is Conditional behaviour with result or Failure or exception behaviour.",
      boundaries: "A runtime trigger attached to a new behavior can co-label Capability when the part also states the new behavior (Each time an entity is saved, copy it to the store counts Capability and Workflow position). A pure timing description counts Workflow position only.",
    },
    {
      label: "Platform or environment fact",
      conditional: true,
      definition: "The part states a concrete runtime, framework, library, language version, browser, device, operating system, deployment or hosting setting, storage engine, or application platform that the product or change runs on or assumes.",
      countWhen: "built with React 18 and runs on Node 22; part of the Vite web app; runs in the browser; deployed on Postgres; targets an iPad.",
      exclude: "A bare product name; a path, helper name or component name treated as a code target; vague words such as the app, the system, the environment or the stack without a concrete technology, version, device or deployment; data volume statements; user roles.",
      boundaries: "The Bean & Leaf shop page is part of the Vite web app counts Platform or environment fact because Vite web app is named technology context, and also Affected area because the page is the subject. The page is src/App.tsx counts Surface only, not Platform fact.",
    },
    {
      label: "Scale or load fact",
      conditional: true,
      definition: "The part states a concrete present or descriptive volume, count, frequency, size, growth rate or concurrency of data, entities, users, requests or events that the system handles or contains.",
      countWhen: "Quantified or explicitly measured load (holds about 48,000 notes today; processes 1,200 requests per day; grows by 500 entities per month; 1,200 active users; dataset contains 250,000 records).",
      exclude: "Vague quantifiers (a lot, many, most) without a quantity or rate; required growth or capacity targets (must support at least 10,000 users) which are Scalability or capacity obligation; latency or speed bounds; memory, tokens, calls or money budgets; record fields and field counts.",
      boundaries: "A part that states both a present baseline and a required target can co-label Scale or load fact and Scalability or capacity obligation only when both clauses are explicit. The store holds about 48,000 notes today counts Scale or load fact only. The store must hold at least 100,000 notes counts Scalability or capacity obligation only. Search runs in the browser over the loaded product list describes mechanism, not measured scale.",
    },
    {
      label: "Term definition",
      conditional: true,
      definition: "The part explicitly defines a project-specific term, word or phrase by equivalence: X means Y, X refers to Y, X is defined as Y, by X we mean Y, we call Y X, or the term X stands for Y.",
      countWhen: "A term and its defining equivalence appear together (A hold means a reservation waiting for pickup; By active lead we mean someone with permission).",
      exclude: "Ordinary descriptions of a field or behavior without defining a word; a worked sample; a filename or identifier; a label used only as a UI string; a condition that uses a word without defining it.",
      boundaries: "A sentence that defines a term and states a rule about its instances counts Term definition plus the other leaf named by the rule only when both are explicit. A draft invoice means an unpaid invoice counts Term definition only. A lead means an agent with the assign permission counts Term definition, not Security obligation.",
    },
  ],
  taskContext: [
    {
      label: "Current behaviour or existing parts",
      definition: "The part describes what the current or existing system, feature, component or workflow does today, or identifies an existing part that the change builds on or modifies without stating a defect, error or desired future state.",
      countWhen: "Present-tense baseline or existing-part description (Today the list shows every entity; The current form loads entities from the store; The feature already uses formatVisit; Existing entities are stored in the store).",
      exclude: "Desired future behavior, outcome or requirement; a defect report with an error, wrong result or reproduction (Observed problem evidence); a direct instruction to connect through existing code (Integration point or new-code bound); migration or compatibility requirement; pure location statement with no behavior or build-on role.",
      boundaries: "A neutral baseline sentence counts Current behaviour or existing parts only. A sentence that reports a failure, crash, wrong result or faulty behavior counts Observed problem evidence. A sentence that tells the implementer to call or reuse an existing helper counts Integration point or new-code bound; if it also describes the existing helper as current usage, both may apply only when each role is explicit. The feature already uses formatVisit from src/lib/visits.ts counts Current behaviour or existing parts. Call formatVisit in src/lib/visits.ts to do the work counts Integration point or new-code bound.",
    },
    {
      label: "Contextual invariant",
      definition: "The part states a broader pre-existing project context invariant: an existing behavior, data value, format, interface, order, record or workflow must remain preserved, unchanged or working while or after the change lands.",
      countWhen: "Preservation language (Keep the current sort order unchanged; Existing entities must keep working; Saved values must remain readable; Leave the current field values as they are); a preservation statement phrased with a negation (Never delete existing entities; Do not touch the existing field values); or a failure branch that explicitly keeps existing user input or state unchanged (keep the typed values).",
      exclude: "A prohibition of a tempting implementation flaw or scope expansion (Negative requirement or non-goal); new desired behavior; migration instructions; compatibility with another version; a generic prohibition with no existing project invariant behind it.",
      boundaries: "Never delete existing entities and Do not touch the existing field values count Contextual invariant only, because they protect broader existing data or state. Never search product descriptions, Do not use browser alerts, Do not add new dependencies and This task must not change the store schema describe tempting flawed implementations or scope exclusions, so they count Negative requirement or non-goal only. If saving fails, keep the typed values counts Failure or exception behaviour and Contextual invariant, not Negative requirement or non-goal. Saved entities must open in the previous release counts Compatibility or portability obligation.",
    },
    {
      label: "Observed problem evidence",
      conditional: true,
      definition: "The part reports concrete evidence of a current defect or faulty behavior: an error message, exception or crash, stack trace, failed status or log, expected versus actual result, reproduction steps, screenshot, or an explicit undesired behavior that is happening now.",
      countWhen: "Observable malfunction (The save action throws a TypeError when the field is missing; The server returns 500; Expected 20 entities but the table came back empty; To reproduce: clear the field and the page crashes; The pay run table lets clerks edit locked payslips when stated as the faulty behavior).",
      exclude: "Generic defect nouns without evidence (bug, broken, issue, problem); planned failure handling (If saving fails, show an inline error); neutral current behavior; performance targets; assumptions; migration plans.",
      boundaries: "A defect noun alone is insufficient unless the part names the observable wrong result, error or reproduction. The page crashes when the field is missing counts Observed problem evidence. Handle a timeout from the store by leaving the form unchanged counts Failure or exception behaviour and Contextual invariant. When a defect report also states the intended failure handling, each clause gets its own leaf.",
    },
    {
      label: "Stated assumption",
      conditional: true,
      definition: "The part explicitly marks a premise as assumed, supposed, presumed, taken for granted or given without proof.",
      countWhen: "Explicit assumption markers (Assume every entity has a unique field; We suppose the endpoint returns JSON; Given that each role has an id, use it as the key; Presumably the store already contains the column; Take for granted that the form is loaded).",
      exclude: "A required precondition stated as a rule (The endpoint requires a field in the request body); a worked sample; an ordinary platform or scale fact; a condition in failure behavior; a statement that happens to be unverified without an assumption marker.",
      boundaries: "A sentence with assume or its clear synonyms counts Stated assumption even when it also gives a consequence or key choice. Assume the store keeps the field in sync counts Stated assumption only. A bare Given the field is empty, show an error counts Failure or exception behaviour and Capability, not Stated assumption, because it gives a triggering condition rather than an assumed premise.",
    },
    {
      label: "Negative requirement or non-goal",
      conditional: true,
      definition: "The part states how a flawed implementation of the change would look: it forbids a tempting micro change, wrong approach, shortcut, prohibited behavior or scope expansion.",
      countWhen: "An explicit prohibition or excluded implementation path (Never search product descriptions; Do not match rows using only the field; Do not use browser alerts; Do not add new packages; This task must not change the store schema; Changing the schema is out of scope; Do not expose the field to viewers when protection is also stated).",
      exclude: "A broader existing project invariant phrased as preservation or with a negation (Never delete existing entities; Do not touch existing field values) which is Contextual invariant; a normal failure branch or exception mechanism; a conditional result; a neutral current behavior; an absence of a feature that is not stated as a prohibition or non-goal.",
      boundaries: "Search product names and SKUs (article numbers such as SKU-4471), never product descriptions counts Capability, Input-output contract and Negative requirement or non-goal. Never delete existing entities and Do not touch the existing field values count Contextual invariant only. Keep the current order unchanged and never search descriptions has two explicit clauses, so it counts Contextual invariant and Negative requirement or non-goal. Do not send an invalid form counts Negative requirement or non-goal; a separate failure-branch sentence counts Failure or exception behaviour. Never display raw field values in error messages counts Negative requirement or non-goal and Security, privacy or safety obligation when a protection purpose is explicit.",
    },
  ],
  functional: [
    {
      label: "Capability",
      definition: "The part predicates an effective capability or behavior requirement: what the user or system can do, what effective behavior must occur, or what effective result must be produced or changed.",
      countWhen: "Effective behavior or result (Users can filter notes by tag; Search product names and SKUs; Show an inline \"✓ Saved\" message and remove it after about 3 seconds; When nothing matches, show \"No products match '<query>'\" and a \"Clear search\" button that clears the input and returns the full list; Remove the product filter from the shop page; Restore the full list).",
      exclude: "A general Fix X or Update X: work request naming a target (Fix the product search on the Bean & Leaf shop page; Update the Bean & Leaf account settings form:); a general code action adding, removing or changing a software unit, data structure, algorithm or test with no effective behavior stated (Add a FilterBar component; Add a nullable due_date column; Extract validation into a helper); static facts about current behavior, platform, data volume or existing parts; a pure implementation predicate; generic wishes without a subject (make it better); test commands.",
      boundaries: "Search product names and SKUs (article numbers such as SKU-4471), never product descriptions counts Capability, Input-output contract and Negative requirement or non-goal. After a successful save, show an inline \"✓ Saved\" message and remove it after about 3 seconds counts Capability, Outcome statement and Conditional behaviour with result. When nothing matches, show ... Clear search ... restores the full list counts Capability and Failure or exception behaviour. Fix the product search on the Bean & Leaf shop page counts Affected area only. Update the Bean & Leaf account settings form: counts Affected area only. Add a FilterBar component and Add a nullable column to the task table do not count Capability; they are code changes if their What changes there test passes.",
    },
    {
      label: "Beneficiary or applicability",
      definition: "The part states a specific person, role, account type, plan or condition to which behavior applies, benefits from it, or is restricted to it.",
      countWhen: "A specific role or group is the beneficiary or applicability condition (Only teachers can edit a due date; The rule applies to enterprise accounts; Available for planners on paid workspaces; Designed for reviewers who manage entities).",
      exclude: "Generic users or the user in a capability or outcome sentence with no specific group or condition; a role mentioned only as an actor in an example; a generic permission check or security requirement; app-wide availability with no condition.",
      boundaries: "Only teachers can edit a due date counts Beneficiary or applicability only; do not add Capability or Security unless the part separately states the ability or an authentication/permission mechanism. The save button retries for the role user names a role only as an example actor, not applicability. The rule applies to enterprise accounts and editors counts Beneficiary or applicability.",
    },
    {
      label: "Input-output contract",
      definition: "The part states the data or behavioral contract of a feature or interface: what input, fields, query terms or events are accepted or searched, what output, response, state or mapping is produced, or which data is included or excluded by that contract.",
      countWhen: "Search or filter scope and fields (Search product names and SKUs, never product descriptions); request or response shape (Accepts a field and returns a JSON list; PATCH sends only changed fields); field-to-result mapping (each field maps to a count); explicit input/output rules; sort order when it is part of a data contract.",
      exclude: "A concrete sample input with its sample output (Worked example); a rule for resolving competing candidates (Precedence or tie-break rule); a user-facing wording or length limit (Usability or output-limit obligation); vague words such as the data, behaviour, logic or validation without named inputs and outputs; a test instruction.",
      boundaries: "Search product names and SKUs (article numbers such as SKU-4471), never product descriptions counts Capability, Input-output contract and Negative requirement or non-goal. It does not count Worked example because it gives no sample input, mechanism and output. The endpoint returns the saved entity counts Input-output contract. Let users search products by name and SKU counts Capability and Input-output contract. Sort by field first and then title counts Precedence or tie-break rule when it decides order; if it is simply a response field ordering contract, count Input-output contract only unless both roles are explicit.",
    },
    {
      label: "Worked example",
      conditional: true,
      definition: "The part unfolds a concrete example: it presents a sample input, entity or scenario, states the rule, process or mechanism that runs on it, and gives the expected output, result or matching behavior.",
      countWhen: "A concrete sample plus the mechanism and result (For example, searching for \"cafe\" returns Café Crème Beans because matching folds accents; Take an entity with an overdue due date; the list marks it in red after comparing dates; Example: choosing Rooftop Set saves that value).",
      exclude: "An illustrative identifier with no mechanism or expected result (article numbers such as SKU-4471); a search scope or input field list; a field description; an example that gives only a name or value without the process and result; a sample test name without a result; a general condition with no sample.",
      boundaries: "For example, a query for \"winter issue\" returns the manuscript titled Winter Issue counts Worked example when the match mechanism is clear from the sentence or denoted by the example rule. Search product names and SKUs (article numbers such as SKU-4471), never product descriptions is Capability, Input-output contract and Negative requirement or non-goal, not Worked example, because SKU-4471 is only an identifier illustration and the sentence neither unfolds a mechanism nor gives a sample expected result.",
    },
    {
      label: "Precedence or tie-break rule",
      conditional: true,
      definition: "The part states which rule, record, candidate or order wins when several could apply, including explicit priority ordering or tie-breaking across competing items.",
      countWhen: "Conflict resolution (When two rules apply, the workspace rule wins); tie-break (Ties go to the oldest entity; If field values are equal, keep the older entity first); explicit ordering (Show pinned entities before all other entities; Sort by field ascending, then by title; newest first when selecting among candidates).",
      exclude: "Human work sequencing (Work order); priority grading of asks (Priority among asks); a single fact with no competing order; a normal conditional result; a simple output format without competing candidates; a sort order stated only as a data field shape without priority rule, which is Input-output contract.",
      boundaries: "When the query is shorter than two characters, show the full list counts Conditional behaviour with result and Capability, not Precedence or tie-break rule. The list shows the newest entities first counts Precedence or tie-break rule and Outcome statement when it states the visible result. Sort by popularity in a results contract counts Input-output contract unless the part states a tie-break or competing-order rule.",
    },
    {
      label: "Failure or exception behaviour",
      conditional: true,
      definition: "The part states how the change handles a runtime failure mode or an exception mechanism. A failure is a runtime failure that may leave the application in a degraded state. An exception is a fail-closed or safe-open mechanism that handles a class of failure modes, rejected or invalid input, missing data, unavailable dependencies or failed results.",
      countWhen: "A runtime failure mode or degraded behavior with handling (If saving fails, show an inline error with a retry action; If the store is unreachable, queue the write for later; Handle a timeout by leaving the form unchanged); a fail-closed exception mechanism (Reject invalid field input with a clear error; Never send an invalid form only when it states what the system does instead); a safe-open exception or fallback mechanism (When nothing matches, show \"No products match '<query>'\" and a Clear search button that restores the full list; When the list is empty, display a short help message); a dependency or permission failure response.",
      exclude: "A non-failure conditional edge or outlier execution mode (When the query is shorter than two characters, show the full list; When more than one entity is selected, show the bulk actions) which is Conditional behaviour with result; a happy-path condition; a pure prohibition with no fallback or exception handling; a generic defect noun without behavior; a test that names only a test (Named test or check); a non-error normal outcome.",
      boundaries: "Failure or exception behaviour does not automatically co-label Conditional behaviour with result. When nothing matches, show \"No products match '<query>'\" with a Clear search button that restores the full list counts Failure or exception behaviour and Capability, not Conditional behaviour with result. If saving fails, keep the typed values and show an inline error counts Failure or exception behaviour, Contextual invariant and Capability, not Conditional behaviour with result. Reject an invalid field with a clear error message counts Failure or exception behaviour. If the query is shorter than two characters, show the full list counts Conditional behaviour with result and Capability only. A sentence that separately states a failure mechanism and an ordinary edge-case execution mode can carry both leaves when each clause passes its own test.",
    },
  ],
  nonFunctional: [
    {
      label: "Performance limit",
      conditional: true,
      definition: "The part bounds a time, speed, latency, render or responsiveness behavior with a concrete numeric threshold or an explicit comparison to a baseline.",
      countWhen: "A numeric or comparative timing bound (The endpoint must answer within 200 ms; Search results must appear in under 300 ms; The initial render must complete in less than 1 second).",
      exclude: "Vague speed wishes without a number or comparison (make it faster); data volume or growth targets (Scale or load fact / Scalability or capacity obligation); memory, CPU, token, call or money budgets (Resource or cost limit); a resource job duration; generic performance nouns (performance, speed) without a bound.",
      boundaries: "The route board must respond within 200 ms counts Performance limit and Affected area because the area is named. Rendering 500 rows must take at most 300 ms counts Performance limit. Keep memory under 40 MB counts Resource or cost limit, not Performance limit. The job may run for at most 30 minutes counts Resource or cost limit. This resolves the old overlap where memory appeared in both definitions.",
    },
    {
      label: "Security, privacy or safety obligation",
      conditional: true,
      definition: "The part requires protection of data, users, systems or assets: authentication, session or token checks, authorization or ownership checks, encryption, masking or redaction, input sanitization or injection prevention, secret handling, personal-data deletion, safe defaults or harm prevention.",
      countWhen: "A concrete protective requirement (Require an authenticated session before returning visits; Encrypt the field before writing it to storage; Sanitize the field input to prevent injection; Mask the field values in logs; Personal data must be removed on account deletion; Verify the role owns the entity).",
      exclude: "Role-only availability or audience (Only agents can open the drawer) which is Beneficiary or applicability; generic secure or security without a protective requirement; a prohibition with no protection purpose; monitoring logs by themselves; permission mention only as an agent role.",
      boundaries: "Only teachers can edit due dates counts Beneficiary or applicability. Verify that the role is allowed to edit the entity counts Security, privacy or safety obligation. Never display raw field values in error messages counts Security, privacy or safety obligation and Negative requirement or non-goal. Mask field values in logs counts Security, privacy or safety obligation; if the part also requires an audit log, Monitoring or observability obligation may apply separately.",
    },
    {
      label: "Accessibility obligation",
      conditional: true,
      definition: "The part requires a change to be usable by people with disabilities or assistive technology: keyboard operation, focus order or focus visibility, screen-reader names, roles or announcements, ARIA, contrast, captions, alt text or equivalent access.",
      countWhen: "A concrete accessibility requirement (Every control must be operable with the keyboard alone; Screen readers must announce each error; The error banner must meet WCAG AA contrast; Give every icon button an aria label; Move focus to the dialog heading).",
      exclude: "General usability, plain-language wording, short messages, layout neatness or output format limits (Usability or output-limit obligation); a generic usable wish with no access mechanism; mobile layout compatibility; user can click behavior.",
      boundaries: "Make the settings form usable with the keyboard counts Accessibility obligation and Capability; it counts Affected area only when the product form itself is named as the affected area, and Surface or What changes there only when code-level evidence passes. Write clear error messages counts Usability or output-limit obligation, not Accessibility. The page must work on iPad counts Compatibility or portability obligation.",
    },
    {
      label: "Usability or output-limit obligation",
      conditional: true,
      definition: "The part bounds or requires the wording, length, format, language, readability, clarity or display volume of what the change produces or shows.",
      countWhen: "Word or character limits, truncation, plain language, reading level, label wording, language, row or page volume, ellipsis behavior, no-jargon or concise-message requirements (Keep the message under 30 words; Show at most 50 rows per page; Truncate long titles after 160 characters; Error text must use plain language at an eighth-grade level).",
      exclude: "Request or response field shapes and mappings (Input-output contract); accessibility access mechanisms; performance time bounds; memory, token or cost budgets; a bare format word such as CSV, Markdown or plain text without an explicit limit or audience requirement; generic nice, simple, clean wishes.",
      boundaries: "Export the data as CSV without a limit or wording rule is not Usability or output-limit obligation; it may be Input-output contract if the output format shape is part of the data contract. Limit the export to 200 rows in a readable table format counts Usability or output-limit obligation. Keep error messages under 20 words in plain language counts Usability or output-limit obligation. Every control has an accessible name counts Accessibility obligation.",
    },
    {
      label: "Compatibility or portability obligation",
      conditional: true,
      definition: "The part requires the change or its stored data to work across named browsers, devices, operating systems, runtimes or versions, or to read, preserve or migrate data from a named prior or alternate format or release.",
      countWhen: "Named environment support (The feature must work in Chrome and Firefox; Support iPad and desktop layouts; Run on macOS, Windows and Linux with Node 20); backward/forward data compatibility (Saved entities from the previous release must open; Read entities from the previous schema).",
      exclude: "A platform fact describing the current stack (The app runs on Node 22); a general works everywhere without named targets; an internal migration plan without an explicit compatibility requirement; contextual invariant within the same version; performance or resource budgets.",
      boundaries: "The app is built with React 18 and runs on Node 22 counts Platform or environment fact, not Compatibility obligation. Old entities must open in the new version counts Compatibility or portability obligation. Existing entities must still be readable during the migration counts Contextual invariant; if it also names a prior release or deployed platform, Compatibility obligation can co-label. Existing data must be migrated counts Rollback or migration path, not Compatibility obligation.",
    },
    {
      label: "Consistency or determinism obligation",
      conditional: true,
      definition: "The part requires identical input to produce identical output, order, identifier or result across repeated runs, reloads, sessions or processes, including idempotence and byte-identical repetition.",
      countWhen: "Repeatability or stable identity (The same query must return the same order every time; Running the import twice must produce identical output; Entity ids must remain stable across reloads; Repeated exports must match byte for byte).",
      exclude: "One-time sort or tie-break rule (Precedence or tie-break rule); cache behavior; a single request/response contract; generic correctness; a visible outcome.",
      boundaries: "Sort by field ascending, then title counts Precedence or tie-break rule. Every run of the same query must return rows in the same order counts Consistency or determinism obligation. The updated field is visible without a reload counts Outcome statement. When a part states both stable order and a sorting rule, both may apply only if each role is explicit.",
    },
    {
      label: "Scalability or capacity obligation",
      conditional: true,
      definition: "The part states a required ability to handle a stated amount, rate, growth multiple or concurrency of users, data, records, requests or load.",
      countWhen: "A required capacity or growth target (The feature must support 100,000 entities without slowdown; The system must handle 500 concurrent users; The import must process 50,000 entities in one run; Plan for at least 200 active workspaces).",
      exclude: "A present or descriptive load fact (The store holds about 48,000 notes today); a latency bound (Performance limit); a resource budget (Use at most 2 MB, tokens); a vague scalable wish without target; a unit or page limit for output display (Usability or output-limit obligation).",
      boundaries: "The store holds about 48,000 notes today counts Scale or load fact only. The store must hold at least 100,000 notes counts Scalability or capacity obligation only. The job processes about 1,000 records each hour counts Scale or load fact. The job must process 50,000 records in one run counts Scalability or capacity obligation. A part stating both an explicit current baseline and an explicit target can carry both.",
    },
    {
      label: "Resource or cost limit",
      conditional: true,
      definition: "The part bounds a consumable resource or cost: memory, CPU, tokens, API calls, money or budget, file size, storage quota, batch duration or energy.",
      countWhen: "A numeric or comparative consumable limit (Keep memory under 40 MB; Each request may use at most 400 tokens; Limit the API budget to 25 dollars per day; Each run may make at most 10 API calls; The job may run for at most 30 minutes; Limit uploads to 10 MB).",
      exclude: "Time to respond or render for a user interaction (Performance limit); data volume or user capacity (Scale or load fact / Scalability or capacity obligation); output length in words/rows (Usability or output-limit obligation); performance speed adjectives without a resource number.",
      boundaries: "Keep the response under 200 ms counts Performance limit. Keep memory under 40 MB counts Resource or cost limit. Keep the message under 30 words counts Usability or output-limit obligation. Handle 10,000 concurrent users counts Scalability or capacity obligation. This removes the old memory overlap between Performance limit and Resource or cost limit.",
    },
    {
      label: "Monitoring or observability obligation",
      conditional: true,
      definition: "The part requires emitting, recording, exposing or alerting operational signals for the change: logs, log fields, metrics, counters, traces, events, dashboards or alerts.",
      countWhen: "Log every failed save with the entity id; Emit a metric for request latency; Record a trace when the form opens; Alert when failures exceed 5 per minute; Create a queue-depth dashboard.",
      exclude: "A prohibition on logging or exposure (Negative requirement or non-goal or Security obligation if privacy); a user-visible status message (Outcome statement); a test that checks a log (Named test or check); a general monitoring word without a signal or mechanism.",
      boundaries: "Log each failed save with the entity id counts Monitoring or observability obligation. Do not log the field value counts Negative requirement or non-goal and, if privacy purpose is stated, Security, privacy or safety obligation. Add an alert when errors exceed 5 counts Monitoring or observability obligation. If saving fails, show an inline error counts Failure or exception behaviour and Capability, not Conditional behaviour with result.",
    },
  ],
  target: [
    {
      label: "Surface",
      definition: "The part names a concrete code surface where the change lives: a source file, file path, directory, component, module, class, function, helper, service, route, handler or other named software unit.",
      countWhen: "A code file or path is named as a location or target (The page is src/App.tsx; The search helpers live in src/search.ts; src/components/FilterBar.tsx); a named code unit is the target (StopEditor; SearchService; search.ts; formatVisit); a path or unit is given as the implementation location of the change.",
      exclude: "Product pages, features, forms, dialogs, panels, editors, lists, tables, headers, buttons, fields or other UI concepts, which are Affected area or Capability context; platform or framework names; product or vendor names; prompt text, message strings or sample values; stack-trace or log frames, test fixtures and evidence paths; a bare path mentioned only in an example with no change role.",
      boundaries: "The page is src/App.tsx and the search helpers live in src/search.ts counts Surface only, not Affected area and not Integration point or new-code bound. The Bean & Leaf shop page is part of the Vite web app counts Affected area and Platform or environment fact, not Surface. Fix the product search on the Bean & Leaf shop page counts Affected area only, not Surface. Update the Bean & Leaf account settings form: counts Affected area only, not Surface. Remove the product filter from the shop page counts Affected area and Capability, not Surface, because the shop page and filter are product UI concepts and no code surface is named.",
    },
    {
      label: "What changes there",
      definition: "The part states a concrete code-level change: it names an implementation element and states how that element changes. Eligible elements include data structures or schema, algorithms or logic, software constructs or units, tests or test infrastructure, configuration structures or comparable implementation elements.",
      countWhen: "A concrete code change is stated (Add a nullable due_date column to the task table; Replace the linear scan in src/search.ts with an accent-folded lookup; Extract the validation logic into a helper in src/validation.ts; Change the status field from a string to an enum; Add a regression test for the empty field case in search.test.ts; Replace snapshot assertions with property tests).",
      exclude: "Generic visible behavior (show an inline message; filter the list; page displays the total); generic UI control additions without a code-level element (Add a filter button to the page); a bare change request (Fix the product search; Update the account settings form:); a conditional result, failure branch or outcome; a pure location statement with no modification (The page is src/App.tsx); a bare test command with no code change (Run npm test); generic wishes.",
      boundaries: "Add a nullable due_date column to the task table counts What changes there. Add a FilterBar component to the header counts What changes there for the code construct addition and Surface if the component or path is a code surface, but not Capability unless it states an effective new behavior. Add a regression test for the empty field case in search.test.ts counts What changes there and Named test or check because it changes test code and names the test. Run npm test before merging counts Named test or check only, not What changes there. The page is src/App.tsx and the search helpers live in src/search.ts counts Surface only, not What changes there. Fix the product search on the Bean & Leaf shop page and Update the Bean & Leaf account settings form: count Affected area only, not What changes there.",
    },
    {
      label: "Integration point or new-code bound",
      definition: "The part states how the change is wired into the current codebase (which existing unit calls it or is called by it, which helper, module, component, endpoint or service it must connect to or reuse) or states an explicit constraint or bound on where new code goes.",
      countWhen: "A wiring relationship is stated (Call the existing formatVisit in src/lib/visits.ts to do the work; Wire the change through StopEditor in src/components/StopEditor.tsx; Register the handler with the existing client; Import the helper from src/lib/notes.ts); an explicit new-code bound (Keep new code inside src/components/FilterBar.tsx; Add no new files; extend the existing module; Create no new modules; the work fits in InvoiceList).",
      exclude: "A bare code location with no wiring or bound (The page is src/App.tsx and the search helpers live in src/search.ts; The feature already uses formatVisit); a stack trace, error log or reproduction path (Observed problem evidence); a platform or framework mention; a test path or sample file; a generic word such as the code, the module or the codebase with no named unit.",
      boundaries: "The page is src/App.tsx and the search helpers live in src/search.ts counts Surface only, because no call relationship or new-code bound is stated. Call formatVisit in src/lib/visits.ts to do the work counts Integration point or new-code bound, and may co-label Surface because src/lib/visits.ts is a code surface. The feature already uses formatVisit from src/lib/visits.ts counts Current behaviour or existing parts; if it states where the change must connect, Integration point or new-code bound can co-label when explicit. A file path in an error stack counts Observed problem evidence, not Integration point or new-code bound.",
    },
    {
      label: "Enumerated places",
      conditional: true,
      definition: "The part explicitly names two or more distinct concrete places, components, files, pages, views, screens or areas that all require the change, or uses both, all, each, or an explicit list of such targets.",
      countWhen: "Multiple named target places (Both the notes panel and the share dialog need the update; The same change is needed in src/a.ts and src/b.ts; The change touches PeopleList, PeopleForm and PeopleStore).",
      exclude: "Multiple fields, labels, roles, values, examples, requirements or test cases that are not target places; a generic everywhere, all or the whole app with no named places; multiple behaviors on one place; a test list.",
      boundaries: "Enumerated places does not itself add Affected area or Capability. If at least one named place is a code surface (file, path, component, module or helper), Surface may co-label; product UI pages, panels and dialogs are not Surface under the code-only rule. Both the notes panel and the share dialog need the update counts Enumerated places only, not Surface. The same change is needed in src/a.ts and src/b.ts counts Enumerated places and Surface. A list of two options (the new card or the old card) is not Enumerated places unless both are change targets.",
    },
    {
      label: "Disambiguated reference",
      conditional: true,
      definition: "The part explicitly distinguishes the intended target from a similar or competing target using a contrast (not, rather than, instead of, new ... not old ..., a named version or sibling).",
      countWhen: "Two similar targets are contrasted (Target the new picker, not the legacy input; Edit src/App.tsx, not src/AppLegacy.tsx; This work targets the share dialog rather than the export dialog).",
      exclude: "A general exclusion or non-goal (Do not touch the settings page) with no near neighbour; a generic preference; a description of one target only; an example comparison; a contrast between behaviors rather than target places.",
      boundaries: "A disambiguated reference does not by itself add Affected area or Surface; add either when the named target passes its own test. The target is the share dialog, not the export dialog counts Disambiguated reference only, because dialogs are UI concepts and not code surfaces. Edit src/App.tsx, not src/AppLegacy.tsx counts Disambiguated reference and Surface because both are code paths. Use the existing helper rather than adding a library counts Decision settled or delegated and Integration point or new-code bound when the choice is explicit, not Disambiguated reference unless it contrasts two named target places.",
    },
  ],
  consequents: [
    {
      label: "Named cross-component consequence",
      definition: "The part names another distinct component, service, consumer or module, upstream or downstream, and states the concrete effect that the change on one has on the other.",
      countWhen: "Two named units and an effect relationship (Changing the entity schema also affects the export table; The new field must flow into the report; Deleting an entity leaves stale rows in the summary store; Adding this event means the refresh panel must update).",
      exclude: "A standalone integration point with no named second unit or no effect; a generic other systems or downstream with no named unit; a normal dependency mention in a test command; a file path in a stack trace; a platform or framework statement.",
      boundaries: "A sentence that states both a migration and a cross-component consequence can co-label Rollback or migration path and Named cross-component consequence when both are explicit. Changing the schema also affects the export consumer, and a migration backfills old entities counts both. Reuse the existing helper in src/lib.ts counts Integration point or new-code bound and Surface because src/lib.ts is a named code path, not Named cross-component consequence.",
    },
    {
      label: "Decision settled or delegated",
      definition: "The part explicitly closes an open implementation or product choice, or explicitly delegates that choice to the agent or implementer.",
      countWhen: "Settled wording (The team chose server-side filtering; Use Postgres for persistence; that choice is settled; The storage format is settled as JSON); delegated wording (You may choose the validation library; Leave the choice of test runner to the implementer; It is up to you which cache library to use).",
      exclude: "A neutral current behavior statement; a plain implementation requirement with no choice language; a recommendation or preference without closing or delegating the choice; a disambiguated target contrast; a test choice treated as a named test.",
      boundaries: "The team settled on storing drafts in the store counts Decision settled or delegated. Use the existing helper instead of adding a library can count Decision settled or delegated and Integration point or new-code bound when the sentence explicitly closes the library choice and names the integration. The team chose server-side filtering; that choice is settled counts Decision settled or delegated only.",
    },
    {
      label: "Work order",
      definition: "The part orders work or analysis steps relative to one another for the implementer: first, then, before, after, start with, finish X before Y, measure first.",
      countWhen: "Human or agent work sequence (First reproduce the bug, then write the fix; Profile the slow query before adding an index; Ship the API change before updating the client; Begin with the data migration, then wire the UI).",
      exclude: "Runtime or system workflow ordering (Workflow position); priority grading among asks (Priority among asks); a single instruction with no ordering; a conditional result; a test command with no sequence.",
      boundaries: "After every save, copy the entity to the store counts Workflow position and Capability, not Work order. Measure the query first, then add an index counts Work order. Backfill the new column first, then switch reads over counts Rollback or migration path and Work order because both steps are explicit. A sentence that says one change should be done before another change can count Work order; do not also add Priority among asks unless the sentence ranks required versus optional.",
    },
    {
      label: "Rollback or migration path",
      conditional: true,
      definition: "The part states how existing data, users, configuration or code move to the new behavior, or how the change is backed up, rolled back, reverted, dual-written or feature-flagged.",
      countWhen: "Migration or backfill (Existing entities need a one-time migration; Backfill the new column before reads switch); conversion (Convert legacy field values to the new format); rollback or restore (Keep a feature flag so the change can be reverted; Write a restore script that undoes the migration; Back up the store before migration); transition (Dual-write entities during the transition).",
      exclude: "New normal behavior or Capability; compatibility requirement that old data opens (Compatibility or portability obligation); an invariant that existing data remains readable during migration (Contextual invariant); a test of migration (Named test or check); deleting old code with no transition path.",
      boundaries: "Add a migration that backfills the new field column for old entities counts Rollback or migration path, not Capability unless it separately states a new user capability. Write a restore script that reverts the schema update counts Rollback or migration path. Existing entities must remain readable while the migration runs counts Contextual invariant; if the part also states the migration step, Rollback or migration path can co-label. Saved entities must open in the previous release counts Compatibility or portability obligation.",
    },
    {
      label: "Priority among asks",
      conditional: true,
      definition: "The part ranks or classifies multiple asks or aspects of the work by importance, required versus optional, must-have versus nice-to-have, blocking versus deferrable.",
      countWhen: "At least two asks or aspects are graded (The crash fix is required; the wording change is optional; Prioritize the import failure over the styling tweak; Mark the animation optional and the security fix required; Only the search bug blocks release).",
      exclude: "One requirement with no comparison; work step ordering (Work order); data or item ordering (Precedence or tie-break rule); a single must without a competing optional ask; a generic wish list.",
      boundaries: "Fix the crash first and then update the label counts Work order if it orders steps; it counts Priority among asks only if it ranks one ask as more important or optional. The migration is mandatory and the animation is nice to have counts Priority among asks. A pointer-resolution rule such as workspace rules before global rules counts Precedence or tie-break rule.",
    },
    {
      label: "Agent conduct rule",
      conditional: true,
      definition: "The part instructs the implementing agent when to ask, stop, wait, confirm, escalate, report uncertainty or avoid guessing or inventing information.",
      countWhen: "Agent-directed uncertainty or approval rule (Ask the owner before changing the production schema; Stop and report uncertainty about the field format; Wait for approval before running the migration; Escalate a missing credential instead of inventing one; Pause and check with the team before changing permissions).",
      exclude: "User-facing security or permission checks (Require authentication, Verify the role owns the entity); a generic negative requirement (Do not use alerts); a note about testing; general advice to be careful.",
      boundaries: "Ask before changing permissions counts Agent conduct rule; Verify that the role owns the record counts Security, privacy or safety obligation. Escalate a missing credential instead of inventing one counts Agent conduct rule, not Negative requirement or non-goal. Leave the choice of test runner to the implementer counts Decision settled or delegated, not Agent conduct rule.",
    },
  ],
};

export const PROOF_LEAVES: ReadonlyArray<LeafAttribute> = [
  {
    label: "Named test or check",
    synonyms: [
      "a test named for this change even when phrased as part of the work",
      "a check command",
    ],
    definition: "The part names a test, test type, test case, check or verification command tied to the change, including a unit, integration, end-to-end, regression, component, snapshot or acceptance test, or a named command such as npm test or npm run typecheck.",
    countWhen: "A concrete test or check instruction or report (Add a regression test for the empty field case; The end-to-end test covers the save flow; Write a test for the filter; Run npm test before merging; npm run typecheck and npm test must pass).",
    exclude: "A generic wish to verify quality with no named test or check; a specific sample behavior with a result (Worked example); a runtime validation rule (Failure or exception behaviour); a test plan with no named check or command; a source document reference.",
    boundaries: "A test or check sentence does not automatically add Capability, Affected area, Surface or Work order. When the part states a concrete test-code change, such as adding or rewriting a test, test case, assertion or test fixture, it counts Named test or check and What changes there. Add a regression test for the empty field case in search.test.ts and Add a unit test for the empty name case count Named test or check and What changes there. A bare check command or test run with no code change (Run npm test before merging; npm run typecheck and npm test must pass) counts Named test or check only. If a sentence separately requests a product change and a test, each clause receives its own leaf.",
  },
  {
    label: "Outcome statement",
    synonyms: [
      "the expected behaviour of a fix",
      "a measurable threshold",
    ],
    definition: "The part states an observable, visible or measurable successful result or end state that must hold after the normal behavior or change: a visible value, message, count, file content, list appearance or success confirmation.",
    countWhen: "Visible or measurable normal result without a failure condition (The updated field is visible without a reload; The export file contains one row per saved entity; An inline message confirms the save; The header shows how many entities are selected; After a successful save, show an inline \"✓ Saved\" message).",
    exclude: "A failure or exception result (Failure or exception behaviour); a generic edge-case execution result (Conditional behaviour with result); a plain description of an existing control (each row has a delete control) which is Capability; an internal shape (Input-output contract); a wish with no observable result; a test command.",
    boundaries: "After a successful save, show an inline \"✓ Saved\" message and remove it after about 3 seconds counts Capability, Outcome statement and Conditional behaviour with result; it does not count Affected area, Surface, What changes there or Failure or exception behaviour. When nothing matches, show \"No products match '<query>'\" and a Clear search button counts Capability and Failure or exception behaviour, not Outcome statement and not Conditional behaviour with result. The endpoint returns 200 with the saved entity counts Input-output contract; if the part also states the visible success confirmation, Outcome statement can co-label when that visible result is explicit.",
  },
  {
    label: "Conditional behaviour with result",
    synonyms: [
      "an edge case with its result",
      "an adversarial input with its expected result",
    ],
    definition: "The part defines an execution mode triggered by a specific condition, typically an edge-case execution state or outlier input data, and states the result or behavior for that condition. It is not the same category as a runtime failure or exception mechanism.",
    countWhen: "A non-failure condition and result are coupled (When the query is shorter than two characters, show the full list; When more than one entity is selected, show the bulk actions; After a successful save, show an inline confirmation; If the list has one item, hide the select-all box).",
    exclude: "A runtime failure mode or exception mechanism (Failure or exception behaviour); a failure branch with a fallback; a no-match, empty-result or unavailable-dependency path; an unconditional result; a runtime workflow trigger with no resulting behavior (Workflow position); a work sequence (Work order); a generic sample (Worked example); a test case that names a test (Named test or check).",
    boundaries: "Conditional behaviour with result and Failure or exception behaviour are distinct when the trigger is a runtime failure, exception, fallback or no-result path; do not automatically co-label Conditional behaviour with result on those. When nothing matches, show \"No products match '<query>'\" and a Clear search button that restores the full list counts Capability and Failure or exception behaviour, not Conditional behaviour with result. If saving fails, keep the typed values and show an inline error counts Failure or exception behaviour, Contextual invariant and Capability, not Conditional behaviour with result. When the query is shorter than two characters, show the full list counts Conditional behaviour with result and Capability, not Failure or exception behaviour. When the list is empty, display a short help message is an empty-result exception path and counts Failure or exception behaviour and Capability, not Conditional behaviour with result.",
  },
];

/** The per-detail gloss and band text the prompt renders under each checklist line. */
export const DETAIL_BANDS: Record<RubricDetail, { gloss: string; bands: string }> = {
  systemContext: {
    gloss: "the system around the task",
    bands: "0 = none; 5 = the product name only; 10 = one leaf; 15 = two leaves; 20 = three or more leaves",
  },
  taskContext: {
    gloss: "the task's footing",
    bands: "0 = none; 10 = one leaf; 15 = two leaves; 20 = three or more leaves",
  },
  functional: {
    gloss: "what must become true",
    bands: "0 = no requirement; 5 = a wish without a subject; 10 = the capability only; 15 = capability plus one or two obligations; 20 = capability plus three or more",
  },
  nonFunctional: {
    gloss: "quality attributes for this change, stated only",
    bands: "0 = none stated; 10 = one kind; 15 = two kinds; 20 = three or more kinds. Absence neither helps nor hurts",
  },
  target: {
    gloss: "where it lives",
    bands: "0 = none; 5 = only the whole product; 10 = one area with no code anchor; 15 = the surface and what changes there, or a name the material cannot confirm; 20 = the surface and either an integration point the material shows or an explicit new-code bound",
  },
  consequents: {
    gloss: "the change's footprint beyond the feature",
    bands: "0 = none addressed and an instance is possible; 5 = one kind; 10 = two kinds; 15 = three kinds; 20 = four or more kinds, or three kinds with the consequence named concretely",
  },
};

/** The three grounds of the changeReq top; the collector may extend them, the structure stays. */
export const CHANGE_REQ_GROUNDS: ReadonlyArray<{ name: string; text: string }> = [
  {
    name: "functional",
    text: "a capability stated together with at least one obligation (a beneficiary, a contract, a worked example, a precedence rule or exception behaviour)",
  },
  { name: "target grounding", text: "a surface named for the change together with what changes there" },
  {
    name: "footprint closure",
    text: "at least one of a named consequence, a settled or delegated decision, a work order, a rollback path or a priority",
  },
];

export const TOP_BANDS: Record<RubricTop, string> = {
  context: "band over the leaves present across systemContext and taskContext. 0 = none; 5 = the product name only; 10 = one leaf; 15 = two leaves; 20 = three or more leaves",
  changeReq: "band over the three grounds. 0 = none; 5 = a wish without a subject; 10 = one ground; 15 = two grounds; 20 = all three grounds, stated so the agent writes no guess",
  successCriterions:
    "The countables are the three labels above; a named test counts even when the draft phrases it as part of the work. 0 = none; 5 = only instructions or a restated capability; 10 = a hope such as \"should work\"; 15 = one countable kind; 20 = a named test or check, or two kinds",
};

const renderLeaf = (leaf: LeafAttribute): string => {
  const base = leaf.conditional ? `${leaf.label} (stated only; absence neither helps nor hurts)` : leaf.label;
  return leaf.synonyms ? `${base} [${leaf.synonyms.join(" | ")}]` : base;
};

/** Renders the six detail checklist lines from the enum data, so the prompt has one source of the labels. */
export function detailChecklists(): string {
  return (Object.keys(DETAIL_BANDS) as RubricDetail[])
    .map((detail) => {
      const band = DETAIL_BANDS[detail];
      return `- ${detail} (${band.gloss}): count: ${DETAIL_LEAVES[detail].map(renderLeaf).join("; ")}. ${band.bands}.`;
    })
    .join("\n");
}

/** Renders the proof top's leaf list, so the reply's successCriterions labels echo exactly these. */
export function proofChecklist(): string {
  return PROOF_LEAVES.map(renderLeaf).join("; ");
}

const norm = (label: string): string => label.trim().toLowerCase();

/** Keeps the labels the reply emitted, split into enum members and unknown extras. Unknown labels never change a count. */
function splitLabels(raw: unknown, enums: ReadonlyArray<LeafAttribute>): { known: string[]; unknown: string[] } {
  const list = Array.isArray(raw) ? raw : [];
  const known = new Set<string>();
  const unknown: string[] = [];
  const enumSet = new Set(enums.map((l) => norm(l.label)));
  for (const item of list) {
    if (typeof item !== "string") continue;
    const n = norm(item);
    if (enumSet.has(n)) known.add(item.trim());
    else unknown.push(item.trim());
  }
  return { known: [...known], unknown };
}

/** Counts the known labels per detail, plus the proof top's own enum. */
export function countLeaves(labels: Partial<RubricLabels>): {
  details: RubricDetailDimensions;
  proof: number;
  proofKinds: string[];
} {
  const details = {} as RubricDetailDimensions;
  for (const detail of Object.keys(DETAIL_LEAVES) as RubricDetail[]) {
    details[detail] = splitLabels(labels[detail], DETAIL_LEAVES[detail]).known.length;
  }
  const proofSplit = splitLabels(labels.successCriterions, PROOF_LEAVES);
  return { details, proof: proofSplit.known.length, proofKinds: proofSplit.known };
}

const FOOTPRINT_LABELS = [
  "Named cross-component consequence",
  "Decision settled or delegated",
  "Work order",
  "Rollback or migration path",
  "Priority among asks",
] as const;

/**
 * Top bands over the subtree unions, keeping the validated v3h anchors.
 * The changeReq top bands over its three grounds; the proof top keeps the
 * validated named-test anchor (a named test or check alone reaches 20).
 */
export function deriveTops(labels: Partial<RubricLabels>): RubricTopDimensions {
  const { details, proof, proofKinds } = countLeaves(labels);
  const contextUnion = details.systemContext + details.taskContext;
  const context = contextUnion === 0 ? 0 : contextUnion === 1 ? 10 : contextUnion === 2 ? 15 : 20;
  const hasIn = (detail: RubricDetail, label: string): boolean =>
    splitLabels(labels[detail], DETAIL_LEAVES[detail]).known.some((l) => norm(l) === norm(label));
  const functionalHasCapability = hasIn("functional", "Capability");
  const functionalObligations = details.functional - (functionalHasCapability ? 1 : 0);
  const ground1 = functionalHasCapability && functionalObligations >= 1;
  const ground2 = hasIn("target", "Surface") && hasIn("target", "What changes there");
  const ground3 = FOOTPRINT_LABELS.some((l) => hasIn("consequents", l));
  const grounds = (ground1 ? 1 : 0) + (ground2 ? 1 : 0) + (ground3 ? 1 : 0);
  const changeReq = grounds === 0 ? 0 : grounds === 1 ? 10 : grounds === 2 ? 15 : 20;
  const namedTest = proofKinds.some((k) => norm(k) === norm("Named test or check"));
  const successCriterions = proof === 0 ? 0 : proof >= 2 || namedTest ? 20 : 15;
  return { context, changeReq, successCriterions };
}

/** The collective score: 25/50/25 top weights on a 0-100 scale (plan decision D21). */
export function weightedTotal(tops: RubricTopDimensions): number {
  return Math.round((tops.context + 2 * tops.changeReq + tops.successCriterions) * 1.25);
}

export type CrossCheckOutcome =
  | { status: "ok" }
  | { status: "flag"; top: RubricTop; reported: number; derived: number }
  | { status: "reject"; top: RubricTop; reported: number; derived: number };

/**
 * The count cross-check: exactly one step (5 points) from the count-derived
 * band is flagged, more than one step rejects the reply.
 * Anchors the bands define without countable material (a wish without a
 * subject; a hope; instructions only) stay consistent when the model emitted
 * no labels, because the count perspective has nothing to check there.
 */
export function crossCheckTops(tops: RubricTopDimensions, labels: Partial<RubricLabels>): CrossCheckOutcome {
  const derived = deriveTops(labels);
  const labelFreeAnchors: Record<RubricTop, ReadonlyArray<number>> = {
    context: [5],
    changeReq: [5],
    successCriterions: [5, 10],
  };
  const hasLabels = (top: RubricTop): boolean => {
    if (top === "successCriterions") return splitLabels(labels.successCriterions, PROOF_LEAVES).known.length > 0;
    if (top === "context")
      return (
        splitLabels(labels.systemContext, DETAIL_LEAVES.systemContext).known.length > 0 ||
        splitLabels(labels.taskContext, DETAIL_LEAVES.taskContext).known.length > 0
      );
    return (
      splitLabels(labels.functional, DETAIL_LEAVES.functional).known.length > 0 ||
      splitLabels(labels.target, DETAIL_LEAVES.target).known.length > 0 ||
      splitLabels(labels.consequents, DETAIL_LEAVES.consequents).known.length > 0
    );
  };
  // Every top is checked: a rejection anywhere rejects the whole reply, even when another top only flags.
  let flag: CrossCheckOutcome | null = null;
  for (const top of Object.keys(derived) as RubricTop[]) {
    const reported = tops[top];
    const expected = derived[top];
    if (reported === expected) continue;
    if (!hasLabels(top) && labelFreeAnchors[top].includes(reported)) continue;
    if (Math.abs(reported - expected) > 5) return { status: "reject", top, reported, derived: expected };
    flag = { status: "flag", top, reported, derived: expected };
  }
  return flag ?? { status: "ok" };
}
