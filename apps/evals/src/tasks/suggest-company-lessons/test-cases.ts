import { type TestCase } from "@/lib/types";
import { type SuggestCompanyLessonsParams } from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import { FIRST_TUTORIAL, POLICY, TUTORIAL, WORDS_ALONE } from "../write-company-lesson/material";

export type CourseCaseInput = Omit<SuggestCompanyLessonsParams, "icons" | "pages"> & {
  pages: readonly { text: string; title: string }[];
};

export type CourseExpected = {
  chapters: { max: number; min: number };
  /** Pages with nothing to do in them, from 1. */
  leavesOut: readonly number[];
  /** Pages that hold more than one lesson can. */
  splits: readonly number[];
};

const CODE_FILES = 14;

/** A page with more files than one lesson has screens, in two halves. */
const LONG = `# Build the customer portal

${Array.from({ length: CODE_FILES }, (_, index) => {
  const half = index < CODE_FILES / 2 ? "Show the invoices" : "Take the payments";

  return `${index % (CODE_FILES / 2) === 0 ? `## ${half}\n\n` : ""}Create \`src/portal/part-${index + 1}.ts\`:

\`\`\`ts title="src/portal/part-${index + 1}.ts"
import { marlowick } from '../client';

export const part${index + 1} = () => marlowick.portal.render('${half}', ${index + 1});
\`\`\``;
}).join("\n\n")}
`;

const MARLOWICK = { company: "Marlowick", language: "en", product: "Marlowick" };

export const TEST_CASES: TestCase<CourseExpected, CourseCaseInput>[] = [
  {
    expected: { chapters: { max: 2, min: 2 }, leavesOut: [], splits: [3] },
    id: "en-own-course",
    userInput: {
      ...MARLOWICK,
      index:
        "# Marlowick for developers\n\nFrom your first draft to a portal where customers pay.\n\n**Section 1: Invoices.** Draft one, then send it.\n\n**Section 2: The portal.** Build the page where customers see and pay what they owe.",
      pages: [
        { text: FIRST_TUTORIAL, title: "Draft an invoice" },
        { text: TUTORIAL, title: "Send an invoice and see who owes you" },
        { text: LONG, title: "Build the customer portal" },
      ],
      task: "",
    },
  },
  {
    expected: { chapters: { max: 1, min: 1 }, leavesOut: [2, 3], splits: [] },
    id: "pt-help-pages",
    userInput: {
      ...MARLOWICK,
      index: "",
      language: "pt",
      pages: [
        { text: WORDS_ALONE, title: "Remind someone who hasn't paid" },
        { text: POLICY, title: "Marlowick refund policy" },
        {
          text: "# What's new in March\n\nWe fixed a bug with totals, changed our logo and moved to a new office. Thank you to everyone who wrote to us.",
          title: "What's new in March",
        },
        {
          text: "# Set a late fee\n\nOpen **Settings > Late fees** and turn on **Add a fee**. Choose a share of the invoice or a fixed amount. It only applies to invoices you send from now on.",
          title: "Set a late fee",
        },
      ],
      task: "Receber em dia sem ficar cobrando",
    },
  },
];
