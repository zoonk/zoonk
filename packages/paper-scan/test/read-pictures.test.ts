import { join } from "node:path";
import { drawSheet } from "@zoonk/paper-scan/draw-sheet";
import { type GrayImage } from "@zoonk/paper-scan/gray-image";
import { type SheetQuestion, layoutSheet } from "@zoonk/paper-scan/layout-sheet";
import { readCards } from "@zoonk/paper-scan/read-cards";
import { findSheet, readSheet } from "@zoonk/paper-scan/read-sheet";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toSvg } from "./bench/to-svg.mts";

async function open(picture: Buffer | string): Promise<GrayImage> {
  const { data, info } = await sharp(
    typeof picture === "string" ? join(import.meta.dirname, "pictures", picture) : picture,
  )
    .flatten({ background: "white" })
    .toColourspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data: new Uint8Array(data), height: info.height, width: info.width };
}

async function cardsIn(picture: string) {
  return readCards(await open(picture))
    .toSorted((one, other) => one.number - other.number)
    .map((card) => `${card.number}${card.answer ?? "?"}`)
    .join(" ");
}

describe("cards held up in a room", () => {
  it("reads students up to 9 meters away, past thumbs, plaid shirts and other cards", async () => {
    await expect(cardsIn("room-1003.jpg")).resolves.toBe(
      "1A 6A 7D 8C 11D 13A 14B 17B 20B 26A 29D 31C 36C 38C 39C 45D 47B 51A 54C 56B 59B 60B",
    );

    await expect(cardsIn("room-1010.jpg")).resolves.toBe(
      "1C 5D 6A 7D 9A 18A 21C 22B 24C 29D 32C 33B 36D 45A 46B 48D 49C 50D 55B 60C",
    );
  });

  it("leaves out a card with a row washed out by a projector, which would read as another", async () => {
    await expect(cardsIn("glare.jpg")).resolves.toBe("26C");
  });

  it("leaves out a card half behind another, which would read as a third", async () => {
    await expect(cardsIn("hidden.jpg")).resolves.toBe("8C 26B 37D 38C 39A");
  });
});

const QUESTIONS: SheetQuestion[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ choices: 4, number: i + 1 })),
  { boxHeight: 20, number: 13 },
];

const CODE = { student: 4021, test: 99_887_766, version: 2 };
const PIXELS_PER_MM = 6;

async function printed(marks: Record<number, number[]>) {
  const [page] = layoutSheet({ paper: "a4", questions: QUESTIONS });

  const extra = page!.bubbles
    .flatMap(({ bubbles, number }) => (marks[number] ?? []).map((choice) => bubbles[choice]!))
    .map(({ x, y }) => `<circle cx="${x}" cy="${y}" r="2.1" fill="#444"/>`)
    .join("");

  const picture = await sharp(
    Buffer.from(
      toSvg(drawSheet({ code: CODE, page: page! }), {
        extra,
        paper: "#fff",
        pixelsPerMm: PIXELS_PER_MM,
      }),
    ),
  )
    .png()
    .toBuffer();

  return { image: await open(picture), page: page! };
}

function isWrong({ answer, number }: { answer: number | null; number: number }) {
  return answer !== number % 4;
}

describe("a printed answer sheet", () => {
  it("says whose it is, reads each answer and asks about two marks", async () => {
    const { image, page } = await printed({ 1: [0], 11: [2], 12: [1, 2], 2: [3] });
    const found = findSheet(image);
    const { questions, written } = readSheet({ image, page, toPicture: found!.toPicture });

    expect(found?.code).toStrictEqual({ ...CODE, page: 1, paper: "a4" });

    expect(
      questions
        .filter((question) => question.answer !== null)
        .map(({ answer, number }) => [number, answer]),
    ).toStrictEqual([
      [1, 0],
      [2, 3],
      [11, 2],
    ]);

    expect(
      questions.filter((question) => question.isDoubtful).map(({ number }) => number),
    ).toStrictEqual([12]);

    expect(written.map(({ number }) => number)).toStrictEqual([13]);
  });

  it("takes one nobody wrote on for blank, and asks about none of its rows", async () => {
    const { image, page } = await printed({});
    const { toPicture } = findSheet(image)!;
    const { questions } = readSheet({ image, page, toPicture });

    expect(
      questions.filter(({ answer, isDoubtful }) => isDoubtful || answer !== null),
    ).toHaveLength(0);
  });

  it("reads a sheet that was folded, with one column a whole row off", async () => {
    const image = await open("folded-sheet.jpg");
    const found = findSheet(image);

    const [page] = layoutSheet({
      paper: "a4",
      questions: Array.from({ length: 30 }, (_, i) => ({ choices: 3, number: i + 1 })),
    });

    const { questions } = readSheet({ image, page: page!, toPicture: found!.toPicture });

    expect(found?.code.student).toBe(5_624_617);

    expect(
      questions
        .map(({ answer, isDoubtful }) =>
          isDoubtful ? "?" : (["A", "B", "C"][answer ?? -1] ?? "-"),
        )
        .join(""),
    ).toBe("ABBBB-B?ACBAAACACCABABBBABCCCA");
  });

  it("reads no neighbor's answer when a fold moves the page by a row or a choice", async () => {
    const marks = Object.fromEntries(QUESTIONS.map(({ number }) => [number, [number % 4]]));
    const { image, page } = await printed(marks);

    const answersWhenOff = ({ down, right }: { down: number; right: number }) =>
      readSheet({
        image,
        page,
        toPicture: (x, y) => ({ x: (x + right) * PIXELS_PER_MM, y: (y + down) * PIXELS_PER_MM }),
      }).questions.filter((question) => question.answer !== null);

    expect(answersWhenOff({ down: 0, right: 0 })).toHaveLength(12);

    for (const down of [-9, 9]) {
      expect(
        answersWhenOff({ down, right: 0 }).filter((question) => isWrong(question)),
      ).toStrictEqual([]);
    }

    for (const right of [-7.6, 7.6]) {
      expect(
        answersWhenOff({ down: 0, right }).filter((question) => isWrong(question)),
      ).toStrictEqual([]);
    }
  });
});
