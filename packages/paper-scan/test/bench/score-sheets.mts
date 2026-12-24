import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type SheetPage, layoutSheet } from "@zoonk/paper-scan/layout-sheet";
import {
  type FoundSheet,
  type ReadSheet,
  findSheet,
  readSheet,
} from "@zoonk/paper-scan/read-sheet";
import { UPRIGHT_FRAME, UPRIGHT_PHOTO, photograph, planFaults } from "./camera.mts";
import { type Random, seededRandom } from "./random.mts";
import { type SheetTruth } from "./sheets.mts";

type Judged = {
  /** Questions a person is asked about that a person would find clear. */
  doubts: string[];
  marks: number;
  /** Two filled, or one half rubbed out: a person has to look. */
  rightlyAsked: number;
  wrong: string[];
};

export type SheetScore = {
  /** From the first picture alone. Null when it didn't show whose sheet it is. */
  first: Judged | null;
  /** From the picture with the fewest doubts, out of up to three. */
  kept: Judged | null;
  milliseconds: number;
};

type Look = { found: FoundSheet; read: ReadSheet };

const MAX_PICTURES = 3;

/** The phone is still pointed at the sheet when it has a doubt, so it looks again. */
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
  const picture = join(folder, `${name}.jpg`);

  if (!existsSync(path) || !existsSync(picture)) {
    return null;
  }

  // eslint-disable-next-line typescript/no-unsafe-assignment -- sheets.mts writes it beside the picture.
  const truth: SheetTruth = JSON.parse(readFileSync(path, "utf8"));
  const random = seededRandom(seed * 17 + (shot === "photo" ? 0 : 5));
  const [page] = layoutSheet({ paper: truth.paper, questions: truth.questions });
  const looks: (Look | null)[] = [];
  let milliseconds = 0;

  while (looks.length < MAX_PICTURES && countDoubts(looks.at(-1)) > 0) {
    // eslint-disable-next-line no-await-in-loop -- The next picture is only taken when this one has a doubt.
    const image = await takePicture({ picture, random, shot });
    const start = performance.now();
    looks.push(lookAt({ image, page: page! }));
    milliseconds ||= performance.now() - start;
  }

  const kept = looks.toSorted((one, other) => countDoubts(one) - countDoubts(other))[0];

  const judge = (look?: Look | null) =>
    look ? judgeLook({ look, name: `${name} ${shot}`, truth }) : null;

  return { first: judge(looks[0]), kept: judge(kept), milliseconds };
}

async function takePicture({
  picture,
  random,
  shot,
}: {
  picture: string;
  random: Random;
  shot: "photo" | "video";
}) {
  const size = shot === "photo" ? UPRIGHT_PHOTO : UPRIGHT_FRAME;
  const { image } = await photograph({ faults: planFaults(random, size), picture, random, size });

  return image;
}

function lookAt({
  image,
  page,
}: {
  image: Parameters<typeof findSheet>[0];
  page: SheetPage;
}): Look | null {
  const found = findSheet(image);

  return found && { found, read: readSheet({ image, page, toPicture: found.toPicture }) };
}

function countDoubts(look?: Look | null) {
  return look ? look.read.questions.filter((question) => question.isDoubtful).length : Infinity;
}

function judgeLook({
  look: { found, read },
  name,
  truth,
}: {
  look: Look;
  name: string;
  truth: SheetTruth;
}): Judged {
  const { page, paper, student, test, version } = found.code;
  const { code } = truth;

  const isRightSheet =
    page === code.page &&
    paper === truth.paper &&
    student === code.student &&
    test === code.test &&
    version === code.version;

  const judged: Judged = {
    doubts: [],
    marks: 0,
    rightlyAsked: 0,
    wrong: isRightSheet ? [] : [`${name}: another sheet's code`],
  };

  for (const mark of truth.marks) {
    const question = read.questions.find((other) => other.number === mark.number)!;
    const seen = question.bubbles.map((bubble) => bubble.darkness.toFixed(2)).join(" ");
    const note = `${name}: ${mark.number} ${mark.kind}, ${seen}`;
    const needsPerson = mark.kind === "two";

    if (question.isDoubtful && (needsPerson || mark.kind === "erased")) {
      judged.rightlyAsked += 1;
    } else if (question.isDoubtful) {
      judged.doubts.push(note);
    } else if (needsPerson || question.answer !== mark.answer) {
      judged.wrong.push(note);
    } else {
      judged.marks += 1;
    }
  }

  return judged;
}
