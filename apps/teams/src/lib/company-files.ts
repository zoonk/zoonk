import "server-only";
import { type TeamsRead } from "@zoonk/core/teams/access/define-teams-capability";
import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import { listCourseWords, listEveryProof } from "@zoonk/core/teams/data/take-out";
import { listEverythingGiven } from "@zoonk/core/teams/results/files";
import { type z } from "zod";
import { csvLine } from "./csv";

const DAY_LENGTH = "2026-12-31".length;

async function read<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { company, sent = {} }: { company: string; sent?: object },
): Promise<z.output<Output> | null> {
  const answer = await runTeamsCapability({ capability, company, sent });
  return answer.status === "ready" ? capability.output.parse(answer.data) : null;
}

function toDay(date: Date | null): string {
  return date ? date.toISOString().slice(0, DAY_LENGTH) : "";
}

type CourseWords = z.output<typeof listCourseWords.output>;

async function* writeCourses(company: string, first: CourseWords) {
  for (let page: CourseWords | null = first; page?.course;) {
    const { course, next }: CourseWords = page;
    yield `${course.title}\n\n${course.lessons.join("\n\n\n")}\n\n\n\n`;

    // oxlint-disable-next-line no-await-in-loop -- Each course starts where the one before it ended.
    page = next ? await read(listCourseWords, { company, sent: { after: next } }) : null;
  }
}

type Proofs = z.output<typeof listEveryProof.output>;
type Proof = Proofs["proofs"][number];

/** In the order whoever checks one reads it. */
const PROOF_COLUMNS: readonly [string, (proof: Proof) => string | null | undefined][] = [
  ["code", ({ code }) => code],
  ["name", ({ name }) => name],
  ["number", ({ number }) => number],
  ["title", ({ title }) => title],
  ["version", ({ trainingVersion }) => trainingVersion?.toString()],
  ["language", ({ language }) => language],
  ["started", ({ startedOn }) => startedOn],
  ["finished", ({ doneOn }) => doneOn],
  ["minutes", ({ minutes }) => minutes?.toString()],
  ["passed", ({ passed }) => (passed === null ? null : toYes(passed))],
  ["valid_until", ({ validUntil }) => validUntil],
  ["source", ({ source }) => source],
  ["signed", ({ signed }) => signed?.how],
  ["signed_on", ({ signed }) => signed?.on],
  ["signed_in_with", ({ signedInWith }) => signedInWith],
  ["taught_by", ({ taught }) => taught?.by],
  ["taught_at", ({ taught }) => taught?.at],
  ["taught_on", ({ taught }) => taught?.on],
  ["without_practice", ({ withoutPractice }) => toYes(withoutPractice)],
  ["confirmed_by", ({ confirmedBy }) => confirmedBy],
  ["file", ({ fileName }) => fileName],
  ["corrected", ({ corrected }) => corrected],
];

function toYes(is: boolean): string {
  return is ? "yes" : "no";
}

async function* writeProofs(company: string, first: Proofs) {
  yield csvLine(PROOF_COLUMNS.map(([name]) => name));

  for (let page: Proofs | null = first; page;) {
    yield page.proofs
      .map((proof) => csvLine(PROOF_COLUMNS.map(([, column]) => column(proof) ?? "")))
      .join("");

    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before it ended.
    page = page.next ? await read(listEveryProof, { company, sent: { after: page.next } }) : null;
  }
}

type Given = z.output<typeof listEverythingGiven.output>;

// oxlint-disable-next-line require-await -- The files are all written the same way, a part at a time.
async function* writePeople(given: Given) {
  yield csvLine([
    "name",
    "number",
    "teams",
    "what",
    "due",
    "started",
    "finished",
    "state",
    "passed",
  ]);

  for (const row of given) {
    yield csvLine([
      row.name,
      row.number ?? "",
      row.groups.join("; "),
      row.title ?? "",
      toDay(row.dueOn),
      toDay(row.startedOn),
      toDay(row.doneOn),
      row.state,
      row.passed ? toYes(row.passed === "passed") : "",
    ]);
  }
}

type Written = {
  name: string;
  parts: AsyncGenerator<string, void>;
  type: "text/csv" | "text/plain";
};

/** Null for whoever may not take it, read before the file starts. */
export const COMPANY_FILES = {
  courses: async (company: string): Promise<Written | null> => {
    const first = await read(listCourseWords, { company });

    return (
      first && { name: "courses.txt", parts: writeCourses(company, first), type: "text/plain" }
    );
  },
  people: async (company: string): Promise<Written | null> => {
    const given = await read(listEverythingGiven, { company });
    return given && { name: "people.csv", parts: writePeople(given), type: "text/csv" };
  },
  proof: async (company: string): Promise<Written | null> => {
    const first = await read(listEveryProof, { company });
    return first && { name: "proof.csv", parts: writeProofs(company, first), type: "text/csv" };
  },
};

export type CompanyFile = keyof typeof COMPANY_FILES;

export function isCompanyFile(name: string): name is CompanyFile {
  return Object.hasOwn(COMPANY_FILES, name);
}
