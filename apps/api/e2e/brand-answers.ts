import { randomUUID } from "node:crypto";

/**
 * What the models would answer on a company's page, so its screens and tests run without AI. The
 * words typed choose the outcome: "beyond", "unclear" and "unsafe" get those, "broken" fails its
 * reading, the names of our test files get what they hold, and anything else is a need the company's first two products help with.
 */

const FIELD = /<untrusted_input name="(?<name>[\w-]+)">\n(?<value>[\s\S]*?)\n<\/untrusted_input>/gu;
const PRODUCT = /^(?<key>P\d+): /gmu;
const TABLE_ROW = /^(?<label>[^|\n]+) \| (?<value>\d[\d.,]*)(?: \||$)/gmu;
const TITLE_WORDS = 8;
const CHART_POINTS = 12;
const MIN_CHART_POINTS = 3;
const HELPING_PRODUCTS = 2;
const SKILL_MARK = "Take step";

const STEPS = [
  "See what's going wrong",
  "Pick where to start",
  "Make the first change",
  "Check that it worked",
];

function readFields(text: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(text.matchAll(FIELD), ({ groups }) => [groups?.name ?? "", groups?.value ?? ""]),
  );
}

function toCheck(question: string) {
  return {
    options: [
      { feedback: "Yes, that's where it starts.", isCorrect: true, text: "What changed first" },
      { feedback: "No, that comes later.", isCorrect: false, text: "What costs the most" },
      { feedback: "No, that changes nothing.", isCorrect: false, text: "What looks the best" },
    ],
    question,
  };
}

function toTitle(words: string): string {
  const title = words
    .replaceAll(/[\d.,!?]/gu, "")
    .trim()
    .split(/\s+/u)
    .slice(0, TITLE_WORDS);

  const [first = "", ...rest] = title.join(" ") || "Get this done";
  return `${first.toUpperCase()}${rest.join("")}`;
}

const NOTHING = {
  fileLine: "",
  isPersonal: false,
  products: [],
  sameAs: "",
  searchTerms: [],
  summary: "",
  title: "",
};

function understand(
  { FILE = "", PRODUCTS = "", WORDS = "" }: Record<string, string>,
  opened: string[] | null,
) {
  const words = WORDS.toLowerCase();

  if (opened) {
    const title = opened.join("; ");
    return { ...NOTHING, outcome: "beyond", summary: title, title };
  }

  if (words.includes("broken")) {
    return null;
  }

  const refused = (["unclear", "unsafe"] as const).find((outcome) => words.includes(outcome));

  if (refused) {
    return { ...NOTHING, outcome: refused };
  }

  const title = toTitle(WORDS);
  const need = { ...NOTHING, summary: `${title}, and it isn't working yet.`, title };

  if (words.includes("beyond")) {
    return { ...need, outcome: "beyond" };
  }

  const [row] = FILE.matchAll(TABLE_ROW);
  const keys = Array.from(PRODUCTS.matchAll(PRODUCT), ({ groups }) => groups?.key ?? "");

  return {
    ...need,
    fileLine: row?.groups ? `${row.groups.value} at ${row.groups.label}` : "",
    outcome: "helps",
    products: keys
      .slice(0, HELPING_PRODUCTS)
      .map((key) => ({ key, line: "Does the slow part for you" })),
  };
}

function answer({ NEED = "" }: Record<string, string>) {
  return {
    description: `${NEED}, step by step.`,
    lessons: STEPS.map((title, index) => ({
      canDo: title,
      description: `${title}, with an example of your own.`,
      estimatedMinutes: 3,
      skills: [`${SKILL_MARK} ${index + 1} ${randomUUID()}`],
      title,
    })),
    objectives: [NEED],
    skillKeys: [],
    title: "Working the way you want",
    tools: [],
  };
}

function toChart(material: string) {
  const points = Array.from(material.matchAll(TABLE_ROW), ({ groups }) => ({
    label: groups?.label ?? "",
    value: groups?.value ?? "",
  })).slice(0, CHART_POINTS);

  return points.length < MIN_CHART_POINTS
    ? null
    : {
        categoryLabel: "When",
        chart: "bar",
        points,
        screen: 1,
        title: "Your numbers",
        unit: null,
        valueLabel: "How many",
      };
}

function explain({ MATERIAL = "" }: Record<string, string>) {
  return {
    ...(MATERIAL && { chart: toChart(MATERIAL) }),
    check: toCheck("What do you look at first?"),
    description: "What's happening in your own case.",
    goFurther: { overviewCourse: "", relatedQuestions: [] },
    recap: ["Something changed.", "It shows in one place.", "That's where you start."],
    screens: [
      { image: null, text: "This is what happens in your case.", title: "Where you are now" },
      { image: null, text: "One thing changes first, and the rest follow.", title: "Why" },
      { image: null, text: "Start there, one step at a time.", title: "What you'll do" },
    ],
    title: "Where you are now",
  };
}

function practice() {
  return {
    questions: ["What changed first?", "Where does it show?", "What do you do next?"].map(
      (question) => toCheck(question),
    ),
    title: "Spot where it starts",
  };
}

/** Terms for the skills `answer` just named; any other search keeps waiting, as before. */
function nameTerms({ ITEMS = "" }: Record<string, string>) {
  return ITEMS.includes(SKILL_MARK) ? { items: [] } : undefined;
}

/** Undefined for a call that isn't about a company's page; null for one that fails on purpose. */
export function answerForBrands(
  prompt: string,
  opened: string[] | null,
): object | null | undefined {
  const fields = readFields(prompt);

  if (fields.WORDS !== undefined && fields.COMPANY !== undefined) {
    return understand(fields, opened);
  }

  if (fields.NEED !== undefined) {
    return fields.PAGES === undefined ? explain(fields) : answer(fields);
  }

  return fields.EXPLANATION === undefined ? nameTerms(fields) : practice();
}
