import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type PrintedCertificate,
  readCertificatePhoto,
} from "@zoonk/ai/tasks/teams/read-certificate-photo";
import {
  type CertificateReading,
  toCertificateReading,
} from "@zoonk/core/teams/proof/certificate-reading";
import { drawPaper } from "./draw-paper";
import { type CertificatePhoto, type ExpectedReading, TEST_CASES } from "./test-cases";

/** The day the papers are read, after every day they print as done. */
const TODAY = "2026-12-23";

function hasWords(said: string | null, words: string | undefined): boolean {
  return words === undefined || (said ?? "").toLowerCase().includes(words.toLowerCase());
}

function isWrongDay(day: string | null, printed: string | undefined): boolean {
  return day !== null && day !== printed;
}

/** A blank where the paper says something is a miss. Anything it says that isn't on the paper is a wrong record. */
function findFaults({ otherName, said, subject }: CertificateReading, expected: ExpectedReading) {
  const wrong = [
    subject === "certificate" && expected.subject !== "certificate" && "took it for a certificate",
    isWrongDay(said.doneOn, expected.doneOn) && `wrong day ${said.doneOn}`,
    isWrongDay(said.validUntil, expected.validUntil) && `wrong end ${said.validUntil}`,
    otherName === null && expected.otherName && "took somebody else's for theirs",
    otherName !== null && !expected.otherName && `read their name as ${otherName}`,
  ].filter((fault) => typeof fault === "string");

  const missed = [
    subject !== expected.subject && `said ${subject}`,
    said.doneOn === null && expected.doneOn && "no day",
    said.validUntil === null && expected.validUntil && "no end",
    !hasWords(said.title, expected.title) && `title ${said.title}`,
    !hasWords(said.givenBy, expected.givenBy) && `school ${said.givenBy}`,
  ].filter((fault) => typeof fault === "string");

  return { missed, wrong };
}

const WRONG_SCORE = 2;
const MISSED_SCORE = 6;
const RIGHT_SCORE = 10;

export const readCertificatePhotoTask: Task<CertificatePhoto, PrintedCertificate, ExpectedReading> =
  {
    description: "Copy the name, the school and the days a photo of a certificate prints.",
    generate: async ({ paper, ...options }) =>
      readCertificatePhoto({ ...options, image: await drawPaper(paper), mediaType: "image/jpeg" }),
    id: "read-certificate-photo",
    name: "Read a certificate's photo",
    priorities: {
      distribution: "private",
      first: "quality",
      reads:
        "Whoever sends it checks each line beside the photo, then somebody at their company does.",
      reason: "A blank is typed in seconds. A wrong day or name can become somebody's record.",
      waits: "They wait on the page with the photo they just took.",
    },
    score: ({ output, testCase }) => {
      const asked = TEST_CASES.find(({ id }) => id === testCase.id);

      if (!asked?.expected) {
        throw new Error(`No answer is written for ${testCase.id}`);
      }

      const { country, name } = asked.userInput;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The task's own output, saved as JSON.
      const printed = JSON.parse(output) as PrintedCertificate;
      const reading = toCertificateReading(printed, { country, name, today: TODAY });
      const { missed, wrong } = findFaults(reading, asked.expected);

      if (wrong.length > 0) {
        return createFixedScore({
          conclusion: [...wrong, ...missed].join("; "),
          score: WRONG_SCORE,
        });
      }

      return missed.length > 0
        ? createFixedScore({ conclusion: missed.join("; "), score: MISSED_SCORE })
        : createFixedScore({ conclusion: "Right", score: RIGHT_SCORE });
    },
    testCases: TEST_CASES,
  };
