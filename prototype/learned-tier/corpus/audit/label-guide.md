# Corpus label guide (independent audit)

Use the canonical rubric leaf labels below. Assign every leaf that the text explicitly expresses. Return labels only from this list.

## Leaf definitions

- **Affected area** (systemContext): The draft names the product area, view, or feature that the change touches.
- **Source of truth** (systemContext): The draft names a ticket, design document, or benchmark that settles the requirement.
- **Workflow position** (systemContext): The draft states where the task sits in the workflow, such as its trigger or the step before it.
- **Platform or environment fact** (systemContext): The draft states a runtime, framework, language version, device, or deployment setting that the change assumes.
- **Scale or load fact** (systemContext): The draft states the volume, frequency, or size of the data that the system handles today.
- **Term definition** (systemContext): The draft defines a project-specific word that it uses.
- **Current behaviour or existing parts** (taskContext): The draft states what the affected parts do today or which existing parts the task builds on.
- **Contextual invariant** (taskContext): The draft pins an existing behaviour, flow, or record as unchanged or as something that must keep working.
- **Observed problem evidence** (taskContext): The draft gives a stack trace, an error message, a wrong result, or steps that reproduce the problem.
- **Stated assumption** (taskContext): The draft marks a condition as true without proof, for example with the word assume.
- **Negative requirement or non-goal** (taskContext): The draft states a behaviour the change must not produce, an input it must reject, or a change that is out of scope.
- **Capability** (functional): The draft states what the change lets the user or the system do.
- **Beneficiary or applicability** (functional): The draft states who benefits or when the behaviour applies.
- **Input-output contract** (functional): The draft states what goes in, what comes out, and what must hold.
- **Worked example** (functional): The draft shows one sample input with the output or result that it must produce.
- **Precedence or tie-break rule** (functional): The draft states which rule, record, or order applies when two could apply.
- **Failure or exception behaviour** (functional): The draft states what the change does on invalid input or when a dependency fails.
- **Performance limit** (nonFunctional): The draft bounds latency, speed, memory, or size with a number or a comparison.
- **Security, privacy or safety obligation** (nonFunctional): The draft requires authentication, data protection, injection safety, or harm prevention for the change.
- **Accessibility obligation** (nonFunctional): The draft requires keyboard, screen-reader, contrast, or similar access to the change.
- **Usability or output-limit obligation** (nonFunctional): The draft bounds the wording, length, format, or language of what the change produces.
- **Compatibility or portability obligation** (nonFunctional): The draft requires the change to work across named browsers, devices, runtime versions, or stored data formats.
- **Consistency or determinism obligation** (nonFunctional): The draft requires the same input to give the same output, or a stable order across runs.
- **Scalability or capacity obligation** (nonFunctional): The draft states how far the change must grow in users, data, or load.
- **Resource or cost limit** (nonFunctional): The draft bounds the tokens, memory, calls, or money that the change may consume.
- **Monitoring or observability obligation** (nonFunctional): The draft requires logs, metrics, traces, or alerts for the change.
- **Surface** (target): The draft names the surface where the change lives.
- **What changes there** (target): The draft names the surface and states what changes on it.
- **Integration point or new-code bound** (target): The draft names an integration point that the material shows, or states an explicit bound for new code.
- **Enumerated places** (target): Where several places change, the draft names each of them.
- **Disambiguated reference** (target): The draft separates the intended target from a near neighbour that carries a similar name.
- **Named cross-component consequence** (consequents): The draft names an upstream or downstream component and the effect that the change has on it.
- **Decision settled or delegated** (consequents): The draft closes an open choice or explicitly gives it to the agent.
- **Work order** (consequents): The draft states an order of work, such as measure first.
- **Rollback or migration path** (consequents): The draft states how existing data or users move to the new behaviour, or how the change is undone.
- **Priority among asks** (consequents): Where the draft makes several asks, it states which comes first or which is optional.
- **Agent conduct rule** (consequents): The draft states when the agent must ask, stop, or report uncertainty.
- **Named test or check** (successCriterions): a test named for this change, even when phrased as part of the work, or a check command.
- **Outcome statement** (successCriterions): the expected behaviour of a fix or a measurable threshold stated as an outcome that must hold.
- **Conditional behaviour with result** (successCriterions): an edge case, adversarial input, or boundary with its expected result.

## Decision conventions

1. Read each text once and assign the leaves it explicitly expresses. Do not infer missing intent. A sentence can carry several leaves.
2. A bare product name (for example "in Harbor Notes") is not an Affected area. An Affected area is a named product area, view, or feature. Generic words such as "page", "app", "main view", "banner", "button", or "field" without a named product surface do not count Surface or Affected area.
3. Change directives: a directive that requests a change ("Fix", "Add", "Remove", "Update", "Change", "Show", "Hide", "Move", "Rename", "Replace", "Make", "Revise", "Delete", "Put") counts Capability, because it states what the change should do.
4. Area and surface both count: when a directive names a concrete product area, view, feature, screen, page, panel, form, list, dialog, editor, header, table, or control, count Affected area (the feature touched) and Surface (where the change lives). Do not treat them as mutually exclusive.
5. What changes there: count it only when the sentence names the surface or product area and states a concrete change on it. "Add", "Remove", "Rename", "Move", "Show", "Hide", "Replace", "Delete", "Put", and "Update ... to ..." name a concrete change and count it. "Make X better", "Make X survive Y", and "Make X easier to use" with a named X also count it. A plain "Fix X" request, or "Fix X so it supports Y", counts Capability but does not count What changes there.
6. Test and check sentences: "Add a unit test ...", "Add a regression test ...", "Write a test ...", "Run npm test ...", and "npm run typecheck and npm test must pass" count Named test or check. Do not also add Capability, Affected area, Surface, or Work order unless the sentence separately requests a product change or orders multiple implementation steps. A bare "Add a unit test for X" does not count Affected area or Capability.
7. Obligation-only sentences:
   - "Support importing or reading stored data from a previous schema" and "must work in named browsers or runtime versions" count Compatibility or portability obligation, not Capability.
   - "Migrate", "backfill", "restore script", "rollback", "feature flag", and "dual-write" count Rollback or migration path, not Capability, unless a separate new behavior is stated.
   - "Only {role}s can use X" counts Beneficiary or applicability. Do not add Capability, Surface, or Security unless the sentence separately states them. Role-only use alone is not a Security obligation; Security needs authentication, permission checks, encryption, sanitization, safety, or harm prevention.
   - A format word alone ("Markdown", "CSV", "plain text") is not a Usability obligation. Usability or output-limit needs an explicit wording, length, format-limit, or language requirement.
8. UI timing versus workflow: "after the user leaves a field" or "after a successful save" inside a UI behavior sentence is not Workflow position. Workflow position covers task workflow steps, triggers, or ordering ("the check runs after X finishes", "trigger the sync after X").
9. Failure and boundary behavior: invalid input or a failed dependency counts Failure or exception behaviour. When the sentence couples an edge case with its resulting behavior, also count Conditional behaviour with result. "Keep the typed values" or "keep the existing fields unchanged" in a failure sentence also counts Contextual invariant.
10. Search and payload statements: "search or filter X by Y", request/response shapes, and sorted output with named fields count Input-output contract alongside Capability when a new capability is requested. "Let users search X by Y" counts Capability and Input-output contract.
11. Long directives: a sentence that adds or updates a list or view and also describes resulting behavior carries every explicit leaf. "lists the existing X newest first" counts Current behaviour or existing parts (existing items it builds on), Precedence or tie-break rule (order rule), and Outcome statement (resulting visible behavior). "opens or restores the selected X" counts Outcome statement.
12. Outcome statement: a visible or measurable result that must hold after an action ("the updated value is visible without a reload", "an inline message confirms the save", "the export contains one row per item"). A plain description of a UI control existing ("each row has a delete control") counts Capability, not Outcome statement.
13. Enumerated places: naming multiple concrete places counts Enumerated places. When at least one named place is a concrete page, view, screen, or area, also count Surface. Do not add Affected area just because several places are enumerated.
14. A truly vague request with no named area, surface, or concrete change gets an empty label list.
15. Use the exact label spelling from the list above.
