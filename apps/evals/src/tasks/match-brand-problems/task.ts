import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks, type TestCase } from "@/lib/types";
import {
  type UnderstoodBrandNeed,
  understandBrandNeed,
} from "@zoonk/ai/tasks/brands/understand-brand-need";
import {
  type LibraryIdentityVerdict,
  decideLibraryIdentity,
} from "@zoonk/ai/tasks/identity/library-identity-decision";
import { normalizeString } from "@zoonk/utils/string";
import { BRAND_COMPANIES, type BrandCompanyId } from "../_fixtures/brand-companies";
import { WORDINGS } from "./wordings";

type MatchInput = {
  at: BrandCompanyId;
  language: string;
  problems: { need: string; words: string }[];
};

type Asked = Pick<UnderstoodBrandNeed, "outcome" | "searchTerms" | "summary" | "title"> & {
  need: string;
  /** The first request of the problem it was counted under. */
  problem: number;
  verdicts: Pick<LibraryIdentityVerdict, "id" | "probability">[];
  words: string;
};

export type MatchOutput = { asked: Asked[] };

const MAX_CANDIDATES = 5;
const STEM_LENGTH = 5;

function toStems(text: string): Set<string> {
  const words = normalizeString(text).split(/[^\p{L}\p{N}]+/u);
  return new Set(words.filter((word) => word.length > 2).map((word) => word.slice(0, STEM_LENGTH)));
}

/** The words production searches its database with, scored on what each earlier problem says. */
function findCandidates({ asked, need }: { asked: readonly Asked[]; need: UnderstoodBrandNeed }) {
  const wanted = toStems([need.title, ...need.searchTerms].join(" "));

  return asked
    .flatMap((item, index) => (item.problem === index ? [{ index, item }] : []))
    .map(({ index, item }) => {
      const has = toStems(`${item.title} ${item.summary}`);
      return { index, item, shared: [...wanted].filter((stem) => has.has(stem)).length };
    })
    .filter(({ shared }) => shared > 0)
    .toSorted((a, b) => b.shared - a.shared)
    .slice(0, MAX_CANDIDATES);
}

/** Everyone asks in turn, as people do, so each is matched with the problems asked before. */
async function matchProblems({ at, language, model, problems }: MatchInput & { model?: string }) {
  const { company, products } = BRAND_COMPANIES[at];

  const read = await Promise.all(
    problems.map(({ words }) =>
      understandBrandNeed({ company, file: null, language, model, products, words }),
    ),
  );

  const asked: Asked[] = [];

  for (const [index, { data }] of read.entries()) {
    const { need = "", words = "" } = problems[index] ?? {};
    const { outcome, searchTerms, summary, title } = data;
    const own = { need, outcome, searchTerms, summary, title, words };

    const same = asked.findIndex(
      (item) => normalizeString(item.title) === normalizeString(title) && title !== "",
    );

    const candidates = same === -1 ? findCandidates({ asked, need: data }) : [];

    // oxlint-disable-next-line no-await-in-loop -- Each request is matched with the ones before it.
    const { match, verdicts } = await decideLibraryIdentity({
      candidates: candidates.map((candidate) => ({
        id: String(candidate.index),
        item: { description: candidate.item.summary, title: candidate.item.title },
      })),
      subject: { item: { description: summary, title }, kind: "problem", language },
    });

    const problem = same === -1 ? Number(match?.id ?? index) : (asked[same]?.problem ?? same);
    asked.push({ ...own, problem, verdicts });
  }

  const [first] = read;

  if (!first) {
    throw new Error("A case needs at least one problem.");
  }

  const sum = (key: "inputTokens" | "outputTokens") =>
    read.reduce((total, run) => total + (run.usage[key] ?? 0), 0);

  return {
    data: { asked },
    systemPrompt: first.systemPrompt,
    usage: { ...first.usage, inputTokens: sum("inputTokens"), outputTokens: sum("outputTokens") },
    userPrompt: first.userPrompt,
  };
}

/** `duplicates` are needs counted more than once; `wrong` are people counted under another's need. */
export function countMatches({ asked }: MatchOutput): { duplicates: number; wrong: number } {
  const problems = Map.groupBy(asked, (item) => item.problem);

  const owners = [...problems.values()].map((people) => {
    const byNeed = [...Map.groupBy(people, (item) => item.need)];
    const [owner] = byNeed.toSorted(([, a], [, b]) => b.length - a.length);
    return { need: owner?.[0], wrong: people.length - (owner?.[1].length ?? 0) };
  });

  return {
    duplicates: owners.length - new Set(owners.map((owner) => owner.need)).size,
    wrong: owners.reduce((total, owner) => total + owner.wrong, 0),
  };
}

const checkMatches: TaskCodeChecks = ({ output }) => {
  const { asked } = JSON.parse(output) as MatchOutput;
  const { duplicates, wrong } = countMatches({ asked });
  const total = asked.length;

  return {
    judgedOutput: output,
    passed: total - duplicates - wrong,
    problems: [
      ...(duplicates > 0 ? [`${duplicates} duplicate problems`] : []),
      ...(wrong > 0 ? [`${wrong} people under another need`] : []),
    ],
    total,
  };
};

/** Asked in rounds, so a need's five wordings are never next to each other. */
function toCase(at: BrandCompanyId): TestCase<undefined, MatchInput> {
  const needs = Object.entries(WORDINGS[at]);
  const rounds = needs[0]?.[1].length ?? 0;

  const problems = Array.from({ length: rounds }, (_, round) =>
    needs.flatMap(([need, wordings]) => {
      const words = wordings[round];
      return words ? [{ need, words }] : [];
    }),
  ).flat();

  const { language } = BRAND_COMPANIES[at];
  return { id: `${language}-${at}`, userInput: { at, language, problems } };
}

export const matchBrandProblemsTask: Task<MatchInput, MatchOutput> = {
  codeChecks: checkMatches,
  description: "Count 200 reworded needs: how many are counted twice, or under another need",
  generate: matchProblems,
  id: "match-brand-problems",
  name: "Count each need once",
  priorities: {
    comparison: { criteria: {}, preference: "separates", trade: COMPARISON_TRADES.shared },
    distribution: "shared",
    first: "quality",
    reads: "The company, as the counts on its Problems page",
    reason:
      "A duplicate splits a need's count and pays for its lessons twice; a wrong match gives someone lessons for another need",
    waits: "The person waits while their need is matched",
  },
  testCases: [
    toCase("bikes"),
    toCase("booking"),
    toCase("clinic"),
    toCase("robots"),
    toCase("startup"),
  ],
};
