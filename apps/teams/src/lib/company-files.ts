import "server-only";
import { type TeamsRead } from "@zoonk/core/teams/access/define-teams-capability";
import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import { listCourseWords, listEveryProof } from "@zoonk/core/teams/data/take-out";
import { toCsvLine } from "@zoonk/utils/csv";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type z } from "zod";
import {
  PROOF_PAGES_END,
  getProofPageWords,
  startProofPages,
  writePersonPage,
} from "./proof-pages";

async function read<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { company, sent = {} }: { company: string; sent?: object },
): Promise<z.output<Output> | null> {
  const answer = await runTeamsCapability({ capability, company, sent });
  return answer.status === "ready" ? capability.output.parse(answer.data) : null;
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

/** Every proof, a page at a time, so years of them never sit whole in memory. */
async function* readProofs(company: string, first: Proofs) {
  for (let page: Proofs | null = first; page;) {
    yield page.proofs;

    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before it ended.
    page = page.next ? await read(listEveryProof, { company, sent: { after: page.next } }) : null;
  }
}

async function* writeProofs(company: string, first: Proofs) {
  yield toCsvLine(PROOF_COLUMNS.map(([name]) => name));

  for await (const proofs of readProofs(company, first)) {
    yield proofs
      .map((proof) => toCsvLine(PROOF_COLUMNS.map(([, column]) => column(proof) ?? "")))
      .join("");
  }
}

/** One person after another. Whoever's records go on in the next page is written once they're all there. */
async function* readPeople(company: string, first: Proofs) {
  let person: Proof[] = [];

  for await (const proofs of readProofs(company, first)) {
    // What was wrong is in the spreadsheet. Here its place is taken by the record that says why.
    for (const proof of proofs.filter(({ isReplaced }) => !isReplaced)) {
      const [last] = person;

      if (last && (last.personId !== proof.personId || last.name !== proof.name)) {
        yield person;
        person = [];
      }

      person.push(proof);
    }
  }

  yield person;
}

async function* writePeople({
  company,
  first,
  locale,
}: {
  company: string;
  first: Proofs;
  locale: SupportedLocale;
}) {
  const words = await getProofPageWords(locale);
  const title = words.title(first.company);
  yield startProofPages({ locale, title });

  for await (const proofs of readPeople(company, first)) {
    yield writePersonPage(proofs, { madeOn: first.madeOn, title, words });
  }

  yield PROOF_PAGES_END;
}

/** The same proof as the spreadsheet, for somebody to read: a page for each person, in one file. */
export async function readProofPages(
  company: string,
  locale: SupportedLocale,
): Promise<AsyncGenerator<string, void> | null> {
  const first = await read(listEveryProof, { company });
  return first && writePeople({ company, first, locale });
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
  proof: async (company: string): Promise<Written | null> => {
    const first = await read(listEveryProof, { company });
    return first && { name: "proof.csv", parts: writeProofs(company, first), type: "text/csv" };
  },
};

export type CompanyFile = keyof typeof COMPANY_FILES;

export function isCompanyFile(name: string): name is CompanyFile {
  return Object.hasOwn(COMPANY_FILES, name);
}
