import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { layoutSheet } from "@zoonk/paper-scan/layout-sheet";
import {
  type FoundSheet,
  type ReadSheet,
  findSheet,
  readSheet,
} from "@zoonk/paper-scan/read-sheet";
import { UPRIGHT_FRAME, UPRIGHT_PHOTO, photograph, planFaults } from "./camera.mts";
import { seededRandom } from "./random.mts";
import { type SheetTruth } from "./sheets.mts";

export type SheetScore = {
  /** Questions a person is asked about that a person would find clear. */
  doubts: string[];
  isFound: boolean;
  marks: number;
  milliseconds: number;
  notes: SheetTruth["notes"];
  /** How many it took to find the sheet. */
  pictures: number;
  /** Two filled, or one half rubbed out: a person has to look. */
  rightlyAsked: number;
  wrong: string[];
};

const MAX_PICTURES = 3;

export async function scoreSheet({
  folder,
  seed,
  shot,
}: {
  folder: string;
  seed: number;
  shot: "photo" | "video";
}): Promise<SheetScore | null> {
  const name = `sheet-${String(seed).padStart(4, "0")}`;
  const path = join(folder, `${name}.json`);

  if (!existsSync(path) || !existsSync(join(folder, `${name}.jpg`))) {
    return null;
  }

  // eslint-disable-next-line typescript/no-unsafe-assignment -- sheets.mts writes it beside the picture.
  const truth: SheetTruth = JSON.parse(readFileSync(path, "utf8"));
  const size = shot === "photo" ? UPRIGHT_PHOTO : UPRIGHT_FRAME;
  const random = seededRandom(seed * 17 + (shot === "photo" ? 0 : 5));
  const [page] = layoutSheet({ paper: truth.paper, questions: truth.questions });
  const picture = join(folder, `${name}.jpg`);
  let pictures = 0;
  let milliseconds = 0;
  let found: FoundSheet | null = null;
  let read: ReadSheet | null = null;

  // A phone looks again by itself while it can't tell whose sheet it is.
  while (!found && pictures < MAX_PICTURES) {
    pictures++;
    const faults = planFaults(random, size);
    // eslint-disable-next-line no-await-in-loop -- The next picture is only taken when this one fails.
    const { image } = await photograph({ faults, picture, random, size });
    const start = performance.now();
    found = findSheet(image);
    read = found && readSheet({ image, page: page!, toPicture: found.toPicture });
    milliseconds = performance.now() - start;
  }

  const score: SheetScore = {
    doubts: [],
    isFound: Boolean(found),
    marks: 0,
    milliseconds,
    notes: truth.notes,
    pictures,
    rightlyAsked: 0,
    wrong: [],
  };

  if (!found || !read) {
    return score;
  }

  const { page: number, student, test, version } = truth.code;
  const { code } = found;

  if (
    code.page !== number ||
    code.paper !== truth.paper ||
    code.student !== student ||
    code.test !== test ||
    code.version !== version
  ) {
    score.wrong.push(`${name} ${shot}: another sheet's code`);
  }

  countMarks({ name: `${name} ${shot}`, read, score, truth });

  return score;
}

function countMarks({
  name,
  read,
  score,
  truth,
}: {
  name: string;
  read: ReadSheet;
  score: SheetScore;
  truth: SheetTruth;
}) {
  for (const mark of truth.marks) {
    const question = read.questions.find((other) => other.number === mark.number)!;
    const seen = question.bubbles.map((bubble) => bubble.darkness.toFixed(2)).join(" ");
    const note = `${name}: ${mark.number} ${mark.kind}, ${seen}`;
    const needsPerson = mark.kind === "two";

    if (question.isDoubtful && (needsPerson || mark.kind === "erased")) {
      score.rightlyAsked += 1;
    } else if (question.isDoubtful) {
      score.doubts.push(note);
    } else if (needsPerson || question.answer !== mark.answer) {
      score.wrong.push(note);
    } else {
      score.marks += 1;
    }
  }
}
