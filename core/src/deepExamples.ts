// In-context examples for the deep reviewer. The draft, quick score and ranked
// missing-leaf queue are the real outputs of the local learned scorer for the
// study-kit A-partial and B-partial drafts. The replies are normalized captures
// from the deep-v13 reviewer on those inputs.
import type { ContextManifest } from "./context";
import type { MissingLeafAttributeInput, QuickScoreInput } from "./deepPrompt";

export interface DeepPromptExampleIssue {
  quote: string;
  problem: string;
  suggestion: string;
}

export interface DeepPromptExampleQuestion {
  question: string;
  why: string;
  options: string[];
}

export interface DeepPromptExampleReply {
  issues: DeepPromptExampleIssue[];
  questions: DeepPromptExampleQuestion[];
  assumptions: string[];
  ready: boolean;
}

export interface DeepPromptExample {
  id: string;
  draft: string;
  manifest: ContextManifest;
  quickScore: QuickScoreInput;
  missingLeafAttributes: MissingLeafAttributeInput[];
  reply: DeepPromptExampleReply;
}

export const DEEP_PROMPT_EXAMPLES: ReadonlyArray<DeepPromptExample> = [
  {
    "id": "A-partial",
    "draft": "Fix the product search on the Bean & Leaf shop page. Search product names and SKUs (article numbers such as SKU-4471), never product descriptions. Make matching accent-insensitive so \"cafe\" finds Café Crème Beans and \"creme\" finds both Crème products. Keep results sorted by popularity. When nothing matches, show \"No products match '<query>'\" with the query the user typed, and a \"Clear search\" button that clears the input and restores the full list.",
    "manifest": {
      "sources": [
        {
          "source": "draft",
          "chars": 452,
          "tokens": 113,
          "included": true,
          "truncated": false,
          "redactions": 0
        },
        {
          "source": "qa",
          "chars": 0,
          "tokens": 0,
          "included": true,
          "truncated": false,
          "redactions": 0
        }
      ],
      "totalTokens": 113,
      "budget": 200000
    },
    "quickScore": {
      "context": 10,
      "changeReq": 10,
      "successCriterions": 15,
      "score": 56
    },
    "missingLeafAttributes": [
      {
        "detail": "consequents",
        "leaf": "Named cross-component consequence",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Source of truth",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Current behaviour or existing parts",
        "sentences": []
      },
      {
        "detail": "target",
        "leaf": "Integration point or new-code bound",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Workflow position",
        "sentences": []
      },
      {
        "detail": "functional",
        "leaf": "Beneficiary or applicability",
        "sentences": []
      },
      {
        "detail": "successCriterions",
        "leaf": "Named test or check",
        "sentences": []
      },
      {
        "detail": "target",
        "leaf": "What changes there",
        "sentences": []
      },
      {
        "detail": "target",
        "leaf": "Surface",
        "sentences": []
      },
      {
        "detail": "successCriterions",
        "leaf": "Outcome statement",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Work order",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Contextual invariant",
        "sentences": [
          "Keep results sorted by popularity."
        ]
      },
      {
        "detail": "consequents",
        "leaf": "Decision settled or delegated",
        "sentences": [
          "Make matching accent-insensitive so \"cafe\" finds Café Crème Beans and \"creme\" finds both Crème products."
        ]
      },
      {
        "detail": "nonFunctional",
        "leaf": "Performance limit",
        "sentences": []
      },
      {
        "detail": "target",
        "leaf": "Disambiguated reference",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Term definition",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Security, privacy or safety obligation",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Scale or load fact",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Scalability or capacity obligation",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Negative requirement or non-goal",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Resource or cost limit",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Platform or environment fact",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Monitoring or observability obligation",
        "sentences": []
      },
      {
        "detail": "functional",
        "leaf": "Worked example",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Stated assumption",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Usability or output-limit obligation",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Agent conduct rule",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Observed problem evidence",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Consistency or determinism obligation",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Compatibility or portability obligation",
        "sentences": []
      },
      {
        "detail": "functional",
        "leaf": "Precedence or tie-break rule",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Accessibility obligation",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Priority among asks",
        "sentences": [
          "Make matching accent-insensitive so \"cafe\" finds Café Crème Beans and \"creme\" finds both Crème products."
        ]
      },
      {
        "detail": "consequents",
        "leaf": "Rollback or migration path",
        "sentences": [
          "Make matching accent-insensitive so \"cafe\" finds Café Crème Beans and \"creme\" finds both Crème products."
        ]
      },
      {
        "detail": "target",
        "leaf": "Enumerated places",
        "sentences": [
          "Fix the product search on the Bean & Leaf shop page."
        ]
      }
    ],
    "reply": {
      "issues": [
        {
          "quote": "Fix the product search on the Bean & Leaf shop page.",
          "problem": "The draft does not say what fails today, and it names no file, component or search code. The agent must guess where the search lives and which behaviour is the bug.",
          "suggestion": "Describe the current wrong behaviour, for example what a query like 'cafe' returns now. Name the search component or file if you know it."
        },
        {
          "quote": "Keep results sorted by popularity.",
          "problem": "The draft does not say where popularity comes from, such as a field, a sales count or a ranking. The agent cannot keep a sort it cannot find, and ties are undefined.",
          "suggestion": "Name the popularity field or source and say how equal results are ordered."
        },
        {
          "quote": "",
          "problem": "No test or check is named to prove the fix works, so the agent cannot tell when it is done.",
          "suggestion": "Name a test or manual check, for example 'cafe' returns Café Crème Beans, 'SKU-4471' finds its product, and a word found only in a description returns nothing."
        }
      ],
      "questions": [
        {
          "question": "What is wrong with the search today?",
          "why": "Accent matching, SKU matching, description matching and the empty state are different bugs. The agent needs to know which to fix.",
          "options": [
            "Accented names are not found",
            "SKUs are not searched or descriptions are matched",
            "The empty-result message or Clear search button is missing or wrong"
          ]
        },
        {
          "question": "Where does the search run and where does the product data come from?",
          "why": "Filtering in the browser or on a server changes where accent-insensitive matching and popularity sorting must be built.",
          "options": [
            "In the browser on an already loaded product list",
            "On the server through an API or database query",
            "Not sure, the agent should find it"
          ]
        },
        {
          "question": "How should the fix be checked?",
          "why": "The agent needs a clear finish line.",
          "options": [
            "Add or update automated tests and run them",
            "Run existing tests only",
            "Manual check in the browser"
          ]
        }
      ],
      "assumptions": [
        "The Bean & Leaf shop page is part of the project the agent works in.",
        "Matching is case-insensitive as well as accent-insensitive.",
        "SKU matching can be partial, so part of 'SKU-4471' also matches.",
        "The empty-state message and Clear search button apply only to the shop page search.",
        "Popularity order already exists in the product data and does not need to be built."
      ],
      "ready": false
    }
  },
  {
    "id": "B-partial",
    "draft": "Fix the account settings form in the Bean & Leaf shop. Show validation errors only after the user leaves a field, not while they are typing; for example, the email error appears after leaving an invalid email field. On Save, send a PATCH to /api/profile through the existing API helper in src/api.ts. After a successful save, show an inline \"✓ Saved\" message next to the Save button and remove it after about 3 seconds; do not use browser alerts or pop-ups. If saving fails, keep everything the user typed, show an inline error \"Couldn't save your changes.\" with a Retry button that retries the save, and do not use alerts. Never send an invalid form.",
    "manifest": {
      "sources": [
        {
          "source": "draft",
          "chars": 651,
          "tokens": 163,
          "included": true,
          "truncated": false,
          "redactions": 0
        },
        {
          "source": "qa",
          "chars": 0,
          "tokens": 0,
          "included": true,
          "truncated": false,
          "redactions": 0
        }
      ],
      "totalTokens": 163,
      "budget": 200000
    },
    "quickScore": {
      "context": 20,
      "changeReq": 10,
      "successCriterions": 20,
      "score": 75
    },
    "missingLeafAttributes": [
      {
        "detail": "consequents",
        "leaf": "Named cross-component consequence",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Source of truth",
        "sentences": []
      },
      {
        "detail": "functional",
        "leaf": "Beneficiary or applicability",
        "sentences": []
      },
      {
        "detail": "successCriterions",
        "leaf": "Named test or check",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Decision settled or delegated",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Workflow position",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Work order",
        "sentences": []
      },
      {
        "detail": "target",
        "leaf": "What changes there",
        "sentences": [
          "On Save, send a PATCH to /api/profile through the existing API helper in src/api.ts."
        ]
      },
      {
        "detail": "taskContext",
        "leaf": "Current behaviour or existing parts",
        "sentences": [
          "Never send an invalid form."
        ]
      },
      {
        "detail": "consequents",
        "leaf": "Priority among asks",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Scalability or capacity obligation",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Scale or load fact",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Consistency or determinism obligation",
        "sentences": []
      },
      {
        "detail": "target",
        "leaf": "Disambiguated reference",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Performance limit",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Resource or cost limit",
        "sentences": []
      },
      {
        "detail": "functional",
        "leaf": "Precedence or tie-break rule",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Term definition",
        "sentences": []
      },
      {
        "detail": "functional",
        "leaf": "Worked example",
        "sentences": []
      },
      {
        "detail": "systemContext",
        "leaf": "Platform or environment fact",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Rollback or migration path",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Compatibility or portability obligation",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Usability or output-limit obligation",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Stated assumption",
        "sentences": []
      },
      {
        "detail": "taskContext",
        "leaf": "Observed problem evidence",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Accessibility obligation",
        "sentences": []
      },
      {
        "detail": "consequents",
        "leaf": "Agent conduct rule",
        "sentences": []
      },
      {
        "detail": "nonFunctional",
        "leaf": "Security, privacy or safety obligation",
        "sentences": [
          "Show validation errors only after the user leaves a field, not while they are typing;"
        ]
      },
      {
        "detail": "target",
        "leaf": "Enumerated places",
        "sentences": [
          "Fix the account settings form in the Bean & Leaf shop."
        ]
      },
      {
        "detail": "nonFunctional",
        "leaf": "Monitoring or observability obligation",
        "sentences": [
          "If saving fails, keep everything the user typed, show an inline error \"Couldn't save your changes.\" with a Retry button that retries the save, and do not use alerts."
        ]
      }
    ],
    "reply": {
      "issues": [
        {
          "quote": "through the existing API helper in src/api.ts",
          "problem": "No source in the material shows that src/api.ts exists or which helper in it to call. The agent would have to guess the helper's name and how it reports failures, and the Retry behaviour depends on that.",
          "suggestion": "Name the helper function to call, or confirm that src/api.ts exists and say how it signals a failed request."
        },
        {
          "quote": "Fix the account settings form in the Bean & Leaf shop.",
          "problem": "The draft says 'fix' but not what is wrong today. It names no file or component for the form and lists no fields. 'Never send an invalid form' needs a validity rule for each field.",
          "suggestion": "Name the form's file or component. Describe the current wrong behaviour. List each field with its validity rule."
        },
        {
          "quote": "",
          "problem": "No test or check is named, so the agent cannot tell when blur-only errors, the 3-second Saved message and the Retry flow work.",
          "suggestion": "Name a test or manual check. For example: leave an invalid email field and see the error, save and see '✓ Saved' disappear after about 3 seconds, fail a save and see Retry resend the typed data."
        }
      ],
      "questions": [
        {
          "question": "Does the form's validation, or its error and saved messages, share code with other forms such as checkout or sign-up that must keep their current behaviour?",
          "why": "If the code is shared, changing when errors appear could break other screens. The agent must know whether to change it in place or only for this form.",
          "options": [
            "Only the account settings form changes; leave all other forms alone",
            "The shared validation may change and the other forms should behave the same way",
            "Not sure; the agent should check and keep other forms unchanged"
          ]
        },
        {
          "question": "Where do the validation rules come from, and which fields does the form have?",
          "why": "The agent must know what counts as invalid for each field. Otherwise it may invent rules that differ from the server's.",
          "options": [
            "Reuse the validation rules already in the form code",
            "Follow the rules the /api/profile endpoint enforces",
            "I will list the fields and rules here"
          ]
        },
        {
          "question": "What check should prove the change works?",
          "why": "The draft names no test or command, so the agent has no finish line.",
          "options": [
            "Add or update automated tests and run the existing test command",
            "Manual check in the browser by following the described steps",
            "Both automated tests and a manual check"
          ]
        }
      ],
      "assumptions": [
        "The Bean & Leaf shop is the web front end in this repository, and the account settings form already exists.",
        "The 'existing API helper' is a function in src/api.ts that the agent can call to send the PATCH request.",
        "'About 3 seconds' allows a small tolerance and does not need an exact timer value.",
        "Retry sends the same data the user typed in the form.",
        "Errors for a field also show after a failed Save attempt on an untouched invalid field, since an invalid form is never sent."
      ],
      "ready": false
    }
  }
];
