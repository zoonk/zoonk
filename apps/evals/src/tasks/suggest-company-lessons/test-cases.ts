import { readFileSync } from "node:fs";
import path from "node:path";
import { type TestCase } from "@/lib/types";
import { type SuggestCompanyLessonsParams } from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import { FIRST_TUTORIAL, POLICY, TUTORIAL, WORDS_ALONE } from "../write-company-lesson/material";

export type CourseCaseInput = Omit<
  SuggestCompanyLessonsParams,
  "hasBeside" | "icons" | "pages" | "pictures"
> & {
  /** From another link, after the course's own. */
  beside?: readonly { text: string; title: string }[];
  pages: readonly { text: string; title: string }[];
  /** Pictures of a help page sent beside the pages, by their numbers in it. */
  sent?: { folder: string; numbers: readonly number[] };
};

export type CourseExpected = {
  /** A lesson called by another company's tool, which nobody new to it knows. */
  bareTitle?: RegExp;
  chapters: { max: number; min: number };
  /** Pages with nothing to do in them, from 1. */
  leavesOut: readonly number[];
  /** What the pages' example calls itself, which nobody choosing a course knows. */
  madeUpName?: RegExp;
  /** The page each picture sent goes with, in the order they're sent. */
  picturePages?: readonly number[];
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

/** Without its pictures, and the icon its headings end in. */
const MANUAL = readFileSync(
  path.join(process.cwd(), "data", "help-pages", "kdenlive-en", "page.txt"),
  "utf8",
).replaceAll(/^\[picture \d+\]\n|\p{Co}/gmu, "");

/** One chapter of the manual, as a page of its own that no picture is in. */
function takeChapter(name: string, next?: string): { text: string; title: string } {
  const start = MANUAL.indexOf(`\n${name}\n`);
  const end = next ? MANUAL.indexOf(`\n${next}\n`) : undefined;
  return { text: `# ${MANUAL.slice(start, end).trim()}`, title: name };
}

type Page = CourseCaseInput["pages"][number];

/** A course a company has comes with the page that introduces it, which is the first. */
const withIntro = (index: string, pages: readonly Page[]) => ({
  index,
  pages: [{ text: index, title: /^# (?<title>.+)$/mu.exec(index)?.groups?.title ?? "" }, ...pages],
});

export const TEST_CASES: TestCase<CourseExpected, CourseCaseInput>[] = [
  {
    expected: { chapters: { max: 2, min: 2 }, leavesOut: [1], splits: [4] },
    id: "en-own-course",
    userInput: {
      ...MARLOWICK,
      ...withIntro(
        "# Marlowick for developers\n\nFrom your first draft to a portal where customers pay.\n\n**Section 1: Invoices.** Draft one, then send it.\n\n**Section 2: The portal.** Build the page where customers see and pay what they owe.",
        [
          { text: FIRST_TUTORIAL, title: "Draft an invoice" },
          { text: TUTORIAL, title: "Send an invoice and see who owes you" },
          { text: LONG, title: "Build the customer portal" },
        ],
      ),
      task: "",
    },
  },
  {
    expected: {
      bareTitle: /^\w+(?: up| to)?(?: an?| the| your)? airtable\b/iu,
      chapters: { max: 1, min: 1 },
      leavesOut: [],
      splits: [],
    },
    id: "en-intro-with-steps",
    userInput: {
      ...MARLOWICK,
      ...withIntro(
        "# Get paid with Marlowick\n\nIn four short lessons you go from nothing to a paid invoice. No spreadsheets.\n\n## Step 1: Sign in\n\nOpen marlowick.example and sign in with your email.\n\n## Step 2: Say what you do\n\nPaste this in the box and change the name:\n\n```\nI'm Mara Lindt and I build fences. I bill by the hour.\nPeople pay me by bank transfer.\n```\n\nPress the arrow. Marlowick fills in your business page while you watch.\n\n## What's coming up\n\n- **Remind someone who hasn't paid**\n- **Set a late fee**\n- **Add an Airtable base**",
        [
          { text: WORDS_ALONE, title: "Remind someone who hasn't paid" },
          {
            text: "# Set a late fee\n\nOpen **Settings > Late fees** and turn on **Add a fee**. Choose a share of the invoice or a fixed amount. It only applies to invoices you send from now on.",
            title: "Set a late fee",
          },
          {
            text: "# Add an Airtable base\n\nIn **Settings > Connections**, choose **Airtable**, sign in and pick a base. From now on each new customer shows up there as a row, with what they owe beside their name.",
            title: "Add an Airtable base",
          },
        ],
      ),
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
  {
    expected: {
      chapters: { max: 2, min: 1 },
      leavesOut: [1],
      madeUpName: /pinecone|lantern/iu,
      splits: [],
    },
    id: "en-another-tool",
    userInput: {
      ...MARLOWICK,
      ...withIntro(
        "# Invoices from a Laravel shop\n\nBuild Pinecone Lantern, a small shop that bills its customers by itself.",
        [
          {
            text: "# What a queue is for\n\nA shop answers its customer first and does the slow work after. Laravel keeps that work in a queue: a list of jobs that another process takes one by one. When one fails, it's tried again, and the customer never waits for it.",
            title: "What a queue is for",
          },
          {
            text: "# Start the shop\n\nYou need PHP 8.4 and Composer.\n\n```bash\ncomposer create-project laravel/laravel pinecone-lantern\ncd pinecone-lantern\nphp artisan serve\n```\n\nOpen http://localhost:8000 and you see Laravel's first page.",
            title: "Start the shop",
          },
          {
            text: "# Add a job\n\n```bash\nphp artisan make:job BillCustomer\n```\n\nOpen `app/Jobs/BillCustomer.php` and give it the order:\n\n```php title=\"app/Jobs/BillCustomer.php\"\npublic function __construct(public Order $order) {}\n\npublic function handle(): void\n{\n    logger('Billing '.$this->order->id);\n}\n```",
            title: "Add a job",
          },
          {
            text: '# Send the invoice from the job\n\n```bash\ncomposer require marlowick/marlowick-php\n```\n\nReplace the log line:\n\n```php title="app/Jobs/BillCustomer.php"\npublic function handle(Marlowick $marlowick): void\n{\n    $marlowick->invoices->send($this->order->toInvoice());\n}\n```\n\nPlace an order. The invoice is in your Marlowick account a few seconds later.',
            title: "Send the invoice from the job",
          },
        ],
      ),
      task: "",
    },
  },
  {
    expected: { chapters: { max: 1, min: 1 }, leavesOut: [1, 4, 5], splits: [] },
    id: "en-docs-beside-the-course",
    userInput: {
      ...MARLOWICK,
      ...withIntro(
        "# Invoices by code\n\nDraft your first invoice from your own code, then send it and see who owes you.",
        [
          { text: FIRST_TUTORIAL, title: "Draft an invoice" },
          { text: TUTORIAL, title: "Send an invoice and see who owes you" },
        ],
      ),
      beside: [
        {
          text: "# Rate limits\n\nEvery account can make 100 requests a minute. Past that, we answer with the status 429 and a header that says when to try again. Ask us when you need more.",
          title: "Rate limits",
        },
        {
          text: "# Invoices\n\nAn invoice is a request for money from one customer.\n\n## The invoice object\n\n`id`, `status` and `total` are on every one. `status` is `draft`, `sent`, `held` or `paid`.\n\n## Create one\n\n`invoices.create` takes a customer and its lines, and gives back a draft.",
          title: "Invoices",
        },
      ],
      task: "",
    },
  },
  {
    expected: { chapters: { max: 2, min: 1 }, leavesOut: [], picturePages: [5, 1, 3], splits: [] },
    id: "en-pictures-beside-the-pages",
    userInput: {
      company: "KDE",
      index: "",
      language: "en",
      pages: [
        takeChapter("Adding clips", "Timeline"),
        takeChapter("Timeline", "Effects"),
        takeChapter("Effects", "Music"),
        takeChapter("Music", "Rendering"),
        takeChapter("Rendering"),
      ],
      product: "Kdenlive",
      sent: { folder: "kdenlive-en", numbers: [16, 3, 11] },
      task: "",
    },
  },
];
