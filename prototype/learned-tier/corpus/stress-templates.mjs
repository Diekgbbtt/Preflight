// Novel realistic stress prompts, authored without reuse of the v2 corpus frames.
// Dev and confirm have separate frame banks and separate domains. Labels follow
// corpus/audit/label-guide.md conventions.

const t = (text, labels) => ({ text, labels });
const one = (text, label) => ({ text, labels: [label] });

export const STRESS_DEV_LEAF_FRAMES = {
  "Affected area": [
    one("The focus of this work is the {area} in {product}.", "Affected area"),
    one("Within {product}, this request concerns the {area}.", "Affected area"),
  ],
  "Source of truth": [
    one("The expected behavior is written down in {doc}.", "Source of truth"),
    one("Issue #{ticket} records the agreed behavior for this change.", "Source of truth"),
  ],
  "Workflow position": [
    one("Once {event} has finished, the validation check runs.", "Workflow position"),
    one("The validation check sits between {event} and the save step.", "Workflow position"),
  ],
  "Platform or environment fact": [
    one("{product} is built with {framework} and runs on {runtime}.", "Platform or environment fact"),
    one("The production build targets {device} and is bundled for the browser.", "Platform or environment fact"),
  ],
  "Scale or load fact": [
    one("On a typical day, {product} processes about {count} {entities}.", "Scale or load fact"),
    one("The {store} currently contains roughly {count} {entities}.", "Scale or load fact"),
  ],
  "Term definition": [
    one("In this brief, \"{term}\" describes a {entity} that is ready for review.", "Term definition"),
    one("We use \"{term}\" to mean a {entity} with a missing {field}.", "Term definition"),
  ],
  "Current behaviour or existing parts": [
    one("At the moment, the {component} renders all {entities} in a single list.", "Current behaviour or existing parts"),
    one("The current implementation keeps {entities} in {store} until the page reloads.", "Current behaviour or existing parts"),
  ],
  "Contextual invariant": [
    one("Existing {entities} must continue to load exactly as they do now.", "Contextual invariant"),
    one("Leave the current {field} ordering unchanged.", "Contextual invariant"),
  ],
  "Observed problem evidence": [
    one("The browser console shows this stack trace: at {helper} ({path}:{line}).", "Observed problem evidence"),
    one("To reproduce: open the {surface}, save an empty {field}, and the page crashes.", "Observed problem evidence"),
  ],
  "Stated assumption": [
    one("Assume every {entity} has a unique {field}.", "Stated assumption"),
    one("We suppose the {endpoint} always returns a valid JSON list.", "Stated assumption"),
  ],
  "Negative requirement or non-goal": [
    one("Do not add any new third-party packages for this task.", "Negative requirement or non-goal"),
    one("Changing the {store} schema is out of scope.", "Negative requirement or non-goal"),
  ],
  "Capability": [
    one("Users gain the ability to {capability}.", "Capability"),
    one("The change introduces the ability to {capability}.", "Capability"),
  ],
  "Beneficiary or applicability": [
    one("Only {role}s on enterprise accounts will see this behavior.", "Beneficiary or applicability"),
    one("This update is intended for {role}s who manage {entities}.", "Beneficiary or applicability"),
  ],
  "Input-output contract": [
    one("The {endpoint} endpoint accepts a {field} value and returns the matching {entity} as JSON.", "Input-output contract"),
    one("The request body carries the changed {fields}, and the response echoes the saved {entity}.", "Input-output contract"),
  ],
  "Worked example": [
    one("Consider a search for \"alpha\", which finds the {entity} whose {field} is \"alpha\" because the query matches that field.", "Worked example"),
    one("Example: the {entity} whose {field} is 5 ranks ahead of one whose {field} is 9 because the sort is ascending.", "Worked example"),
  ],
  "Precedence or tie-break rule": [
    one("If two {entities} have the same {field}, show the older one first.", "Precedence or tie-break rule"),
    one("Sort results by {field} ascending, then by title.", "Precedence or tie-break rule"),
  ],
  "Failure or exception behaviour": [
    t("If the {endpoint} request fails, show a retry button.", ["Capability", "Failure or exception behaviour"]),
    t("When saving fails, display an inline error.", ["Capability", "Failure or exception behaviour"]),
  ],
  "Performance limit": [
    t("The {surface} must become interactive in under {ms} milliseconds.", ["Affected area", "Performance limit"]),
    one("Each call to {endpoint} may take no more than {ms} ms.", "Performance limit"),
  ],
  "Security, privacy or safety obligation": [
    one("Encrypt the {field} before writing it to {store}.", "Security, privacy or safety obligation"),
    one("Require an authenticated session before returning any saved {entities}.", "Security, privacy or safety obligation"),
  ],
  "Accessibility obligation": [
    one("A user must be able to reach and use each control by keyboard.", "Accessibility obligation"),
    one("Screen readers must announce each validation error.", "Accessibility obligation"),
  ],
  "Usability or output-limit obligation": [
    one("Keep the confirmation text under {words} words and free of jargon.", "Usability or output-limit obligation"),
    one("Show at most {rows} rows per page in the table.", "Usability or output-limit obligation"),
  ],
  "Compatibility or portability obligation": [
    one("Users need the feature to function on {browser} and {browser2}.", "Compatibility or portability obligation"),
    one("Older saved {entities} have to keep opening after the upgrade.", "Compatibility or portability obligation"),
  ],
  "Consistency or determinism obligation": [
    one("The same search must return the same order on every run.", "Consistency or determinism obligation"),
    one("Repeated exports of the same {entity} must match byte for byte.", "Consistency or determinism obligation"),
  ],
  "Scalability or capacity obligation": [
    one("At minimum, {store} has to store {count} {entities}.", "Scalability or capacity obligation"),
    one("The system must handle {count} concurrent users without slowdown.", "Scalability or capacity obligation"),
  ],
  "Resource or cost limit": [
    one("Requests have a ceiling of {tokens} tokens each.", "Resource or cost limit"),
    one("Keep memory use below {mb} MB during the export.", "Resource or cost limit"),
  ],
  "Monitoring or observability obligation": [
    one("Write a log record containing the {entity} id whenever a save fails.", "Monitoring or observability obligation"),
    one("Publish latency and error-rate metrics.", "Monitoring or observability obligation"),
  ],
  "Surface": [
    one("This work stays within {componentPath}.", "Surface"),
    one("The {component} component is where this work happens.", "Surface"),
  ],
  "What changes there": [
    one("Introduce a nullable {field} column in the {entity} schema.", "What changes there"),
    one("Move the {field} validation logic into its own helper function.", "What changes there"),
  ],
  "Integration point or new-code bound": [
    t("Build on the existing {helper} code in {helperPath}.", ["Integration point or new-code bound", "Surface"]),
    t("Confine new code to {componentPath}.", ["Integration point or new-code bound", "Surface"]),
  ],
  "Enumerated places": [
    one("The update is required on both the {surface} and the {surface2}.", "Enumerated places"),
    t("Three modules need the patch: {component}, {component2}, and {helper}.", ["Enumerated places", "Surface"]),
  ],
  "Disambiguated reference": [
    t("Work in {component} rather than {component2}.", ["Disambiguated reference", "Surface"]),
    t("Make the change in {componentPath} rather than {componentPath2}.", ["Disambiguated reference", "Surface"]),
  ],
  "Named cross-component consequence": [
    one("Changing the {entity} record also affects the {component} summary.", "Named cross-component consequence"),
    one("The new {field} must flow into the export report.", "Named cross-component consequence"),
  ],
  "Decision settled or delegated": [
    one("The team already chose server-side filtering; treat that as settled.", "Decision settled or delegated"),
    one("You may choose which validation library to use.", "Decision settled or delegated"),
  ],
  "Work order": [
    one("Reproduce the failure before implementing a fix.", "Work order"),
    one("Profile the slow query before adding an index.", "Work order"),
  ],
  "Rollback or migration path": [
    one("Add a migration that backfills the new {field} column for old {entities}.", "Rollback or migration path"),
    one("Put the change behind a feature flag so it can be disabled quickly.", "Rollback or migration path"),
  ],
  "Priority among asks": [
    one("The data-loss bug is mandatory; the label wording is optional.", "Priority among asks"),
    one("Prioritize the import failure over the styling tweak.", "Priority among asks"),
  ],
  "Agent conduct rule": [
    one("Ask the owner before deleting any saved {entities}.", "Agent conduct rule"),
    one("If the {field} format is unclear, stop and report the uncertainty.", "Agent conduct rule"),
  ],
  "Named test or check": [
    t("Cover the blank {field} branch with a new test.", ["Named test or check", "What changes there"]),
    one("Execute npm test before the merge.", "Named test or check"),
  ],
  "Outcome statement": [
    one("The new {field} shows on screen without refreshing the page.", "Outcome statement"),
    one("The export file contains one row for each saved {entity}.", "Outcome statement"),
  ],
  "Conditional behaviour with result": [
    t("When fewer than two characters are typed, display every {entity}.", ["Capability", "Conditional behaviour with result"]),
    t("When no {entities} match the filter, show an empty-state hint.", ["Capability", "Failure or exception behaviour"]),
  ],
};

export const STRESS_CONFIRM_LEAF_FRAMES = {
  "Affected area": [
    one("This ticket is about the {area} of {product}.", "Affected area"),
    one("For {product}, the work centers on the {area}.", "Affected area"),
  ],
  "Source of truth": [
    one("Treat {doc} as the authority for the required behavior.", "Source of truth"),
    one("Everything must conform to the decisions in {doc}.", "Source of truth"),
  ],
  "Workflow position": [
    one("The cleanup runs only after {event} has completed.", "Workflow position"),
    one("The step happens between {event} and the following check.", "Workflow position"),
  ],
  "Platform or environment fact": [
    one("The codebase runs on Node {nodeVersion} and uses {framework}.", "Platform or environment fact"),
    one("The service is deployed on {runtime} with {framework}.", "Platform or environment fact"),
  ],
  "Scale or load fact": [
    one("Each week, the team handles around {count} new {entities}.", "Scale or load fact"),
    one("There are approximately {count} active {entities} in the database right now.", "Scale or load fact"),
  ],
  "Term definition": [
    one("By \"{term}\", this document means the latest saved version of a {entity}.", "Term definition"),
    one("A \"{term}\" is defined here as a {entity} that belongs to one workspace.", "Term definition"),
  ],
  "Current behaviour or existing parts": [
    one("As it stands, the form submits every {field} to {endpoint} right away.", "Current behaviour or existing parts"),
    one("The feature already uses {helper} from {helperPath}.", "Current behaviour or existing parts"),
  ],
  "Contextual invariant": [
    one("The public behavior of {component} must stay the same.", "Contextual invariant"),
    one("All existing {field} values stay as they are after the change.", "Contextual invariant"),
  ],
  "Observed problem evidence": [
    one("The server log contains a 500 response from {endpoint} when saving a {entity}.", "Observed problem evidence"),
    one("Expected {count} {entities}, but the table came back empty with no warning.", "Observed problem evidence"),
  ],
  "Stated assumption": [
    one("Given that each {role} already has an id, use that id as the key.", "Stated assumption"),
    one("The design presumes that {store} already contains the {field} column.", "Stated assumption"),
  ],
  "Negative requirement or non-goal": [
    t("Never display raw {field} values in error messages.", ["Negative requirement or non-goal", "Security, privacy or safety obligation"]),
    one("This change must not rename the existing {component} export.", "Contextual invariant"),
  ],
  "Capability": [
    one("With this update, a user is able to {capability}.", "Capability"),
    one("The change introduces support to {capability}.", "Capability"),
  ],
  "Beneficiary or applicability": [
    one("The new option applies to {role} accounts and {role2} accounts.", "Beneficiary or applicability"),
    one("{role}s who review {entities} are the people this change helps.", "Beneficiary or applicability"),
  ],
  "Input-output contract": [
    one("Given a {entity} id, the {component} returns that {entity} with its current {field}.", "Input-output contract"),
    one("The API maps each {field} to the number of {entities} that use it.", "Input-output contract"),
  ],
  "Worked example": [
    one("Take the {entity} named \"{sample}\"; the list shows it highlighted because its {field} matches the active filter.", "Worked example"),
    one("As an illustration, filtering by {field} leaves only the {entity} named \"{sample}\" because its {field} matches the chosen value.", "Worked example"),
  ],
  "Precedence or tie-break rule": [
    one("When a workspace rule and a global rule conflict, the workspace rule wins.", "Precedence or tie-break rule"),
    one("Show pinned {entities} before all other {entities}.", "Precedence or tie-break rule"),
  ],
  "Failure or exception behaviour": [
    one("Reject an invalid {field} with a clear error message.", "Failure or exception behaviour"),
    one("If the {store} is unreachable, queue the write for later.", "Failure or exception behaviour"),
  ],
  "Performance limit": [
    one("Search results need to appear within {ms} ms.", "Performance limit"),
    one("Keep the initial screen render below {ms} milliseconds.", "Performance limit"),
  ],
  "Security, privacy or safety obligation": [
    one("Remove {field} values from log output before shipping this change.", "Security, privacy or safety obligation"),
    one("Verify that the current {role} is allowed to edit the {entity}.", "Security, privacy or safety obligation"),
  ],
  "Accessibility obligation": [
    one("Give every icon button a descriptive aria label.", "Accessibility obligation"),
    one("The dialog must keep keyboard focus inside it until it closes.", "Accessibility obligation"),
  ],
  "Usability or output-limit obligation": [
    one("Write error messages in plain language at an eighth-grade reading level.", "Usability or output-limit obligation"),
    one("Titles longer than {chars} characters end with an ellipsis.", "Usability or output-limit obligation"),
  ],
  "Compatibility or portability obligation": [
    one("Support both {device} and desktop screen sizes.", "Compatibility or portability obligation"),
    one("The package has to run on macOS, Windows, and Linux with Node {nodeVersion}.", "Compatibility or portability obligation"),
  ],
  "Consistency or determinism obligation": [
    one("Each {entity} keeps the same id across reloads.", "Consistency or determinism obligation"),
    one("Two runs of the import have to yield the same output.", "Consistency or determinism obligation"),
  ],
  "Scalability or capacity obligation": [
    one("One import run has to ingest {count} {entities}.", "Scalability or capacity obligation"),
    one("Plan for at least {count} active workspaces at once.", "Scalability or capacity obligation"),
  ],
  "Resource or cost limit": [
    one("Keep daily API spend at or below {dollars} dollars.", "Resource or cost limit"),
    one("The job may run for no more than {minutes} minutes.", "Resource or cost limit"),
  ],
  "Monitoring or observability obligation": [
    one("Alert when error counts exceed {threshold} per minute.", "Monitoring or observability obligation"),
    one("Record a trace event each time a {field} is rejected.", "Monitoring or observability obligation"),
  ],
  "Surface": [
    one("This update lives in {componentPath}.", "Surface"),
    one("The target source file for this work is {componentPath}.", "Surface"),
  ],
  "What changes there": [
    one("Change the {field} field type from string to enum in the {entity} schema.", "What changes there"),
    one("Swap the nested {field} lookup for a hash map keyed by the normalized value.", "What changes there"),
  ],
  "Integration point or new-code bound": [
    t("Route the new behavior via {component} in {componentPath}.", ["Integration point or new-code bound", "Surface"]),
    t("Implement this within {component} at {componentPath}.", ["Integration point or new-code bound", "Surface"]),
  ],
  "Enumerated places": [
    t("Two components change: {component} and {component2}.", ["Enumerated places", "Surface"]),
    one("This update applies to both the {surface} and the {surface2}.", "Enumerated places"),
  ],
  "Disambiguated reference": [
    one("This work applies to the new {field} picker, not the legacy input.", "Disambiguated reference"),
    one("Point this work at the {surface} rather than the {surface2}.", "Disambiguated reference"),
  ],
  "Named cross-component consequence": [
    one("Adding this event means the {component} must refresh its cached count.", "Named cross-component consequence"),
    one("A deleted {entity} leaves stale rows in the {component} table.", "Named cross-component consequence"),
  ],
  "Decision settled or delegated": [
    one("The storage format is settled as plain JSON.", "Decision settled or delegated"),
    one("The implementer can pick whichever test runner they prefer.", "Decision settled or delegated"),
  ],
  "Work order": [
    one("Ship the API change before updating the client.", "Work order"),
    one("Begin with the data migration, then wire the UI.", "Work order"),
  ],
  "Rollback or migration path": [
    one("Write a restore script that reverts the schema update.", "Rollback or migration path"),
    one("Old {entities} need a one-time conversion to the new format.", "Rollback or migration path"),
  ],
  "Priority among asks": [
    one("The accessibility fix comes before the color change.", "Work order"),
    one("Mark the animation as optional and the security fix as required.", "Priority among asks"),
  ],
  "Agent conduct rule": [
    one("Get sign-off from the owner before the migration runs.", "Agent conduct rule"),
    one("When a credential is missing, report it instead of making one up.", "Agent conduct rule"),
  ],
  "Named test or check": [
    t("Write a complete end-to-end test covering the save flow.", ["Named test or check", "What changes there"]),
    t("Write a focused test covering {helper}.", ["Named test or check", "What changes there"]),
  ],
  "Outcome statement": [
    one("A short inline message confirms that the save succeeded.", "Outcome statement"),
    one("The header shows how many {entities} are selected.", "Outcome statement"),
  ],
  "Conditional behaviour with result": [
    t("When the user cancels, return to the previous list.", ["Capability", "Conditional behaviour with result"]),
    t("If the list is empty, display a short help message.", ["Capability", "Failure or exception behaviour"]),
  ],
};

export const STRESS_DEV_DIRECTIVES = [
  t("Update the {area} in {product} so users can {capability}.", ["Affected area", "Capability"]),
  t("Add {field} filtering to the {area} so users can narrow {entities}.", ["Affected area", "Capability"]),
  t("Make the {area} usable with a screen reader.", ["Accessibility obligation", "Affected area", "Capability"]),
  one("Do not show the {field} to {role} accounts.", "Negative requirement or non-goal"),
  t("If the {endpoint} request times out, show an inline error.", ["Capability", "Failure or exception behaviour"]),
  one("Send a PATCH request to {endpoint} carrying only the {fields} that changed.", "Input-output contract"),
  t("Call the existing {helper} in {helperPath} to do the work.", ["Integration point or new-code bound", "Surface"]),
  t("Add a unit test for the empty {field} branch.", ["Named test or check", "What changes there"]),
  one("Both {browser} and {browser2} must execute the feature correctly.", "Compatibility or portability obligation"),
  one("Record a log line for every failed {entity} save, including its id.", "Monitoring or observability obligation"),
  t("The {area} must finish loading within {ms} ms.", ["Affected area", "Performance limit"]),
  t("Show an inline error if the {store} connection drops.", ["Capability", "Failure or exception behaviour"]),
];

export const STRESS_CONFIRM_DIRECTIVES = [
  t("Change the {area} on the {surface} so it shows a {field} column.", ["Affected area", "Capability"]),
  t("Hide the {thing} from the {surface} header.", ["Affected area", "Capability"]),
  t("Rename the {control} on the {surface} to \"Done\".", ["Affected area", "Capability"]),
  one("Make the {area} quicker to scan.", "Affected area"),
  one("Do not touch the {store} schema in this change.", "Negative requirement or non-goal"),
  t("If more than one {entity} is selected, show the bulk action bar.", ["Capability", "Conditional behaviour with result"]),
  t("Write a keyboard-focus test for the {surface}.", ["Named test or check", "What changes there"]),
  one("Existing links to saved {entities} must keep working.", "Contextual invariant"),
  one("The {endpoint} must answer in at most {ms} ms.", "Performance limit"),
  one("Ask the owner before changing permissions for {role} accounts.", "Agent conduct rule"),
  one("Add a metric that counts failed {entity} saves.", "Monitoring or observability obligation"),
  one("Every run of the same query must return rows in the same order.", "Consistency or determinism obligation"),
];

export const STRESS_DEV_SCENARIOS = [
  {
    id: "ticket-validation",
    parts: [
      one("Saving with a missing {field} crashes with a TypeError.", "Observed problem evidence"),
      t("Fix the {area} on the {surface} so users can {capability}.", ["Affected area", "Capability"]),
      one("Leave the {field} sort order as it is.", "Contextual invariant"),
      t("Display just the first page once matches pass {count} {entities}.", ["Capability", "Conditional behaviour with result"]),
      t("When no {entities} match, display a short empty-state hint.", ["Capability", "Failure or exception behaviour"]),
      t("Write a test that exercises an empty {field}.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "save-flow",
    parts: [
      t("Add validation for the {fields} on the {surface}.", ["Affected area", "Capability"]),
      one("Send a PATCH request to {endpoint} with both changed values.", "Input-output contract"),
      t("Route the request through the existing {helper} in {helperPath}.", ["Integration point or new-code bound", "Surface"]),
      t("If the {endpoint} call fails, show an inline error with a retry button.", ["Capability", "Failure or exception behaviour"]),
      one("Do not submit the form while a save is already running.", "Negative requirement or non-goal"),
      one("A brief message confirms a successful save.", "Outcome statement"),
    ],
  },
  {
    id: "keyboard-access",
    parts: [
      t("Enable full keyboard operation for the {surface}.", ["Accessibility obligation", "Affected area", "Capability"]),
      one("Every interactive control must have a name that screen readers can announce.", "Accessibility obligation"),
      one("Validation errors must be announced to assistive technology.", "Accessibility obligation"),
      one("The dialog must keep keyboard focus inside until it closes.", "Accessibility obligation"),
      t("Add an end-to-end test for the tab order.", ["Named test or check", "What changes there"]),
      one("Preserve the current {field} values as they are.", "Contextual invariant"),
    ],
  },
  {
    id: "perf-index",
    parts: [
      t("Loading {count} {entities} in the {area} currently takes several seconds.", ["Affected area", "Current behaviour or existing parts", "Scale or load fact"]),
      one("Profile the slow query first, then add the index.", "Work order"),
      t("Responses from the {area} have to arrive in {ms} ms or less.", ["Affected area", "Performance limit"]),
      one("Keep the current sort order for {entities}.", "Contextual invariant"),
      one("Every run of the same query must return rows in the same order.", "Consistency or determinism obligation"),
      one("Add a metric for query latency.", "Monitoring or observability obligation"),
    ],
  },
  {
    id: "permissions",
    parts: [
      one("The new {thing} is available to {role}s only.", "Beneficiary or applicability"),
      one("Require permission before showing the {field} to a viewer.", "Security, privacy or safety obligation"),
      one("Encrypt the {field} before storing it in {store}.", "Security, privacy or safety obligation"),
      one("Reject expired sessions on every request to {endpoint}.", "Security, privacy or safety obligation"),
      t("Cover the permission-denied path in an automated test.", ["Named test or check", "What changes there"]),
      one("Changing the {store} schema is excluded from this task.", "Negative requirement or non-goal"),
    ],
  },
  {
    id: "migration",
    parts: [
      one("Existing {entities} require a one-time migration into the new {field} format.", "Rollback or migration path"),
      t("Backfill the new column first, then switch reads over.", ["Rollback or migration path", "Work order"]),
      one("Keep a feature flag around so the change can be reversed.", "Rollback or migration path"),
      one("Existing {entities} must remain readable while the migration runs.", "Contextual invariant"),
      one("Write a restore script that undoes the migration.", "Rollback or migration path"),
      t("Write a migration regression test.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "telemetry",
    parts: [
      one("Write a structured log entry for each failed save with the {entity} id.", "Monitoring or observability obligation"),
      one("Emit a counter metric for retries.", "Monitoring or observability obligation"),
      one("Fire an alert once errors pass {threshold} per minute.", "Monitoring or observability obligation"),
      t("Display a chart of queue depth on the {surface}.", ["Affected area", "Capability", "Monitoring or observability obligation"]),
      t("Add a test that checks the log event.", ["Named test or check", "What changes there"]),
      one("Queue order has to stay stable.", "Contextual invariant"),
    ],
  },
  {
    id: "platform",
    parts: [
      one("{product} is a {framework} application that runs on {runtime}.", "Platform or environment fact"),
      one("The feature has to run in {browser} and {browser2}.", "Compatibility or portability obligation"),
      one("Keep the {store} schema out of scope for this task.", "Negative requirement or non-goal"),
      one("Two requests with the same input must return the same response.", "Consistency or determinism obligation"),
      one("Support at least {count} concurrent sessions without slowdown.", "Scalability or capacity obligation"),
      one("The initial screen must paint in less than {ms} ms.", "Performance limit"),
    ],
  },
];

export const STRESS_CONFIRM_SCENARIOS = [
  {
    id: "list-filter",
    parts: [
      one("At present, the list shows every {entity} with no way to narrow it.", "Current behaviour or existing parts"),
      t("Fix the {area} on the {surface} so users can {capability}.", ["Affected area", "Capability"]),
      t("Show the full list when the query has fewer than two characters.", ["Capability", "Conditional behaviour with result"]),
      one("Keep the current {field} ordering unchanged.", "Contextual invariant"),
      one("Do not match rows using only the {field}.", "Negative requirement or non-goal"),
      t("Cover the filter with a unit test.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "form-save",
    parts: [
      t("Add field validation to the {surface}.", ["Affected area", "Capability"]),
      t("Display an error beside a field after the user tabs away from it.", ["Capability", "Failure or exception behaviour"]),
      one("Post the changed {fields} to {endpoint}.", "Input-output contract"),
      t("If saving fails, show an inline error with a retry action.", ["Capability", "Failure or exception behaviour"]),
      one("Never send the form while required fields are empty.", "Negative requirement or non-goal"),
      one("The saved values appear in the list right away.", "Outcome statement"),
    ],
  },
  {
    id: "sync",
    parts: [
      t("Each time a {entity} is saved, copy it to {store}.", ["Capability", "Workflow position"]),
      t("If the copy fails, retry twice before showing a warning.", ["Capability", "Failure or exception behaviour"]),
      t("If the retry also fails, display a warning banner.", ["Capability", "Failure or exception behaviour"]),
      one("Items in the queue stay in sequence.", "Contextual invariant"),
      t("Cover retry-queue behavior in a test.", ["Named test or check", "What changes there"]),
      one("Record the {entity} id in a log line for every failed sync.", "Monitoring or observability obligation"),
    ],
  },
  {
    id: "accessibility",
    parts: [
      t("Make the {surface} navigable with the keyboard alone.", ["Accessibility obligation", "Affected area", "Capability"]),
      one("Screen-reader users need a name announced for each control.", "Accessibility obligation"),
      one("Error messages must meet WCAG AA color contrast.", "Accessibility obligation"),
      one("Move focus to the dialog heading when the dialog opens.", "Accessibility obligation"),
      one("The focus ring must remain visible on every button.", "Accessibility obligation"),
      t("Cover keyboard focus order in a test.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "planning",
    parts: [
      one("Treat the crash fix as required and the wording tweak as optional.", "Priority among asks"),
      one("The team settled on storing drafts in {store}.", "Decision settled or delegated"),
      one("Confirm with the owner before touching the production {store} schema.", "Agent conduct rule"),
      t("Write a regression test for the crash.", ["Named test or check", "What changes there"]),
      one("Reproduce the fault before writing the fix.", "Work order"),
      one("If the {field} behavior is unclear, stop and report the uncertainty.", "Agent conduct rule"),
    ],
  },
  {
    id: "limits",
    parts: [
      one("Right now, {store} contains around {count} {entities}.", "Scale or load fact"),
      one("The service must serve {count} concurrent users.", "Scalability or capacity obligation"),
      one("Each call is limited to {tokens} tokens.", "Resource or cost limit"),
      one("Calls to {endpoint} have a {ms} ms ceiling.", "Performance limit"),
      one("Files saved as old {entities} must load in the prior version.", "Compatibility or portability obligation"),
      one("Trigger an alert if the failure rate passes {threshold} per minute.", "Monitoring or observability obligation"),
    ],
  },
  {
    id: "docs-source",
    parts: [
      one("{doc} specifies how this must behave.", "Source of truth"),
      one("The form currently lists every {entity} without filters.", "Current behaviour or existing parts"),
      t("Add filtering by {field} to the {surface}.", ["Affected area", "Capability"]),
      t("Write a test for the new filter.", ["Named test or check", "What changes there"]),
      one("Leave the saved {field} values as they are.", "Contextual invariant"),
      t("The list orders the existing {entities} newest first.", ["Current behaviour or existing parts", "Outcome statement", "Precedence or tie-break rule"]),
    ],
  },
  {
    id: "data-contract",
    parts: [
      one("{product} is hosted on {runtime} and written in {framework}.", "Platform or environment fact"),
      one("Requests to {endpoint} carry a {field} and receive matching {entities} in reply.", "Input-output contract"),
      one("To illustrate, looking up \"{query}\" yields the {entity} titled \"{sample}\".", "Worked example"),
      one("The response includes a total count for the matched {entities}.", "Input-output contract"),
      t("If the request body is malformed, return a 400 with an error message.", ["Failure or exception behaviour", "Input-output contract"]),
      t("Add a test for the empty result case.", ["Named test or check", "What changes there"]),
    ],
  },
];

export const STRESS_DEV_BRIEFS = [
  {
    id: "brief-route-board",
    parts: [
      t("The status column on the route board sometimes shows yesterday's stops.", ["Affected area", "Observed problem evidence"]),
      t("Add a live status refresh to the route board page.", ["Affected area", "Capability"]),
      one("Keep the existing stop sort order unchanged.", "Contextual invariant"),
      t("If the depot feed is unavailable, show a short warning banner.", ["Capability", "Failure or exception behaviour"]),
      t("Write a test covering the refresh flow.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "brief-checkin",
    parts: [
      t("The check-in desk shows archived visits by default.", ["Affected area", "Current behaviour or existing parts"]),
      t("Change the check-in page to show only visits scheduled for today.", ["Affected area", "Capability"]),
      one("Repeating that lookup always produces visits in one fixed order.", "Consistency or determinism obligation"),
      t("Add a unit test for the today filter.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "brief-export",
    parts: [
      t("The export dialog currently saves assets with their original filenames.", ["Affected area", "Current behaviour or existing parts"]),
      t("Update the export dialog to rename downloaded assets with the project prefix.", ["Affected area", "Capability"]),
      one("The filename list must contain at most {chars} characters.", "Usability or output-limit obligation"),
      one("Keep the existing download folder behavior unchanged.", "Contextual invariant"),
      t("Add a regression test for filenames with spaces.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "brief-due-date",
    parts: [
      t("Assignments in Chalkboard Classroom currently expire at midnight UTC.", ["Affected area", "Current behaviour or existing parts"]),
      t("Change the assignment editor to show the due date in the student's local timezone.", ["Affected area", "Capability"]),
      one("Only teachers can edit a due date.", "Beneficiary or applicability"),
      t("When a student has no timezone saved, show the due date in UTC.", ["Capability", "Failure or exception behaviour"]),
      t("Add a unit test for the timezone conversion.", ["Named test or check", "What changes there"]),
    ],
  },
];

export const STRESS_CONFIRM_BRIEFS = [
  {
    id: "brief-showings",
    parts: [
      t("The showing calendar currently lists every listing in the neighborhood.", ["Affected area", "Current behaviour or existing parts"]),
      t("Add a neighborhood filter to the listings page.", ["Affected area", "Capability"]),
      one("Only agents can open the offer drawer.", "Beneficiary or applicability"),
      t("If two showings overlap, show a warning on the calendar.", ["Capability", "Conditional behaviour with result"]),
      t("Add a test for overlapping showings.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "brief-payrun",
    parts: [
      t("The pay run table lets clerks edit locked payslips.", ["Affected area", "Observed problem evidence"]),
      one("Locking a pay run must require manager approval.", "Security, privacy or safety obligation"),
      t("If the approval is missing, keep the pay run open and show a status message.", ["Capability", "Contextual invariant", "Failure or exception behaviour"]),
      one("The same pay run must produce identical totals on every recalculation.", "Consistency or determinism obligation"),
      t("Add a regression test for locked payslips.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "brief-budget",
    parts: [
      t("The budget sheet shows vendor deposits without a running total.", ["Affected area", "Current behaviour or existing parts"]),
      t("Update the budget table to show a running total per vendor.", ["Affected area", "Capability"]),
      one("Each booking may use at most {dollars} dollars of contingency.", "Resource or cost limit"),
      one("Keep the existing deposit rows unchanged.", "Contextual invariant"),
      t("Add a unit test for the running total.", ["Named test or check", "What changes there"]),
    ],
  },
  {
    id: "brief-review",
    parts: [
      t("The review queue currently assigns every manuscript to the editor.", ["Affected area", "Current behaviour or existing parts"]),
      t("Change the review panel to let editors assign a reviewer.", ["Affected area", "Beneficiary or applicability", "Capability"]),
      t("When a reviewer declines, return the manuscript to the queue.", ["Capability", "Conditional behaviour with result"]),
      one("Log each assignment with the reviewer id.", "Monitoring or observability obligation"),
      t("Add an end-to-end test for reviewer assignment.", ["Named test or check", "What changes there"]),
    ],
  },
];

export const STRESS_DEV_VAGUE_BASES = [
  "Could you tidy this up",
  "This feels clunky somehow",
  "Please make it better",
  "Something here is off",
  "Can we improve the overall flow",
  "This needs another pass",
  "It is not quite right yet",
  "Please clean this up a little",
];

export const STRESS_CONFIRM_VAGUE_BASES = [
  "This is still rough around the edges",
  "Please give this some polish",
  "It could feel smoother",
  "Can you tighten this up",
  "Not sure this is working well",
  "Let us improve this overall",
  "This needs a small cleanup",
  "Please make the experience nicer",
];

export const STRESS_VAGUE_TAILS = [
  "when you get a chance",
  "before the next review",
  "as soon as it fits",
  "without causing churn",
  "for the upcoming demo",
  "in a quick follow-up",
  "once the current work lands",
  "at some point this week",
];
