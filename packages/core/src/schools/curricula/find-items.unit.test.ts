import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { findPlace } from "../places/find-place";
import {
  type Curriculum,
  curriculumFrameworkSchema,
  curriculumItemSchema,
  showCurriculumItem,
} from "./curriculum";
import { buildItemIndex, findItems } from "./find-items";
import bncc from "./generated/bncc.json";
import { readLearningCommons } from "./sources/learning-commons";

const [base, computing] = z
  .array(
    z.strictObject({ framework: curriculumFrameworkSchema, items: z.array(curriculumItemSchema) }),
  )
  .parse(bncc);

const SAMPLE = new URL("../../../fixtures/learning-commons-sample/", import.meta.url);

async function* openLines(file: string) {
  yield* readFileSync(new URL(`${file}.jsonl`, SAMPLE), "utf8").split("\n");
}

const states: Curriculum[] = await Array.fromAsync(readLearningCommons({ openLines }));

function inPlace(place: string) {
  const inState = states.filter(({ framework }) => framework.place === place);
  return buildItemIndex(inState.flatMap(({ items }) => items));
}

const INDEX = {
  bncc: buildItemIndex(base?.items ?? []),
  commonCore: inPlace("US"),
  computing: buildItemIndex(computing?.items ?? []),
  texas: inPlace("US-TX"),
};

type Typed = [typed: string, grade: string, subject: string, code: string];

function findFirst({
  curriculum,
  grade,
  subject,
  typed,
}: {
  curriculum: keyof typeof INDEX;
  grade: string;
  subject: string;
  typed: string;
}) {
  const [first] = findItems({ grade, index: INDEX[curriculum], limit: 10, subject, typed });
  return first && { code: first.code, subject: first.subjects.includes(subject) };
}

/** Whether each of these Brazilian codes is about writing. */
const areWriting = (codes: string[]) =>
  codes.map((code) => Boolean(base?.items.find((item) => item.code === code)?.isWriting));

describe("which items are about writing", () => {
  it("knows Brazil's by the practice they sit under, and high school's by name", () => {
    // A story, an opinion, and high school's planning and writing.
    expect(areWriting(["EF67LP30", "EF35LP15", "EM13LP15"])).toStrictEqual([true, true, true]);
    // Punctuation, reading a story, writing in English as a second language, and geometry.
    expect(areWriting(["EF67LP33", "EF35LP26", "EF06LI15", "EF06MA22"])).toStrictEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it("knows Common Core's by their strand", () => {
    const items = states.flatMap((state) => state.items);
    const writing = items.filter(({ isWriting, teachable }) => isWriting && teachable);

    expect(new Set(writing.map(({ code }) => code))).toStrictEqual(
      new Set(["W.6.1", "W.6.1.a", "W.6.1.b", "W.6.2", "W.6.2.a", "W.6.3", "W.6.3.a", "W.6.4"]),
    );
  });
});

describe("what a teacher types finds the right item first", () => {
  it.each<Typed>([
    ["ef06ma07", "6", "math", "EF06MA07"],
    ["EF 06 MA 07", "6", "math", "EF06MA07"],
    ["EF6MA7", "6", "math", "EF06MA07"],
    ["ma07", "6", "math", "EF06MA07"],
    ["BNCC EF06MA07", "6", "math", "EF06MA07"],
    ["ef67lp08", "7", "portuguese", "EF67LP08"],
    ["em13lgg102", "EM2", "art", "EM13LGG102"],
    ["frações", "6", "math", "EF06MA07"],
    ["fração equivalente", "6", "math", "EF06MA07"],
    ["porcentagem", "6", "math", "EF06MA13"],
    ["número pi", "7", "math", "EF07MA33"],
    ["plano cartesiano", "7", "math", "EF07MA19"],
    ["revolucao francesa", "8", "history", "EF08HI04"],
    ["células", "6", "science", "EF06CI05"],
    ["sistema solar", "9", "science", "EF09CI14"],
  ])("BNCC: %s", (typed, grade, subject, code) => {
    expect(findFirst({ curriculum: "bncc", grade, subject, typed })).toStrictEqual({
      code,
      subject: true,
    });
  });

  it.each<Typed>([
    ["ef03co1", "3", "computing", "EF03CO01"],
    ["ef 06 co 01", "6", "computing", "EF06CO01"],
    ["criptografia", "9", "computing", "EF09CO05"],
    ["internet", "6", "computing", "EF69CO10"],
  ])("BNCC computing: %s", (typed, grade, subject, code) => {
    expect(findFirst({ curriculum: "computing", grade, subject, typed })).toStrictEqual({
      code,
      subject: true,
    });
  });

  it.each<Typed>([
    ["6rp3", "6", "math", "6.RP.A.3"],
    ["6.rp.3c", "6", "math", "6.RP.A.3.c"],
    ["5nf1", "5", "math", "5.NF.A.1"],
    ["a-rei.4", "10", "math", "HSA-REI.B.4"],
    ["percent of a number", "6", "math", "6.RP.A.3.c"],
    ["equivalent fractions", "4", "math", "4.NF.A.1"],
    ["quadratic equations", "9", "math", "HSA-REI.B.4"],
  ])("Common Core: %s", (typed, grade, subject, code) => {
    expect(findFirst({ curriculum: "commonCore", grade, subject, typed })).toStrictEqual({
      code,
      subject: true,
    });
  });

  it.each<Typed>([
    ["5.3(A)", "5", "math", "5.3A"],
    ["5.3a", "5", "science", "5.3A"],
    ["TEKS 5.3A", "5", "english", "5.3A"],
    ["111.7.b.3.A", "5", "math", "5.3A"],
    ["5.3", "5", "math", "5.3A"],
    ["divide decimals", "5", "math", "5.3F"],
  ])("Texas: %s", (typed, grade, subject, code) => {
    expect(findFirst({ curriculum: "texas", grade, subject, typed })).toStrictEqual({
      code,
      subject: true,
    });
  });

  it("finds nothing for a sentence no topic answers, whatever small words they share", () => {
    const typed = "The history of our town's bridge";

    expect(findItems({ index: INDEX.commonCore, limit: 10, typed })).toStrictEqual([]);
  });

  it("shows the same code from every subject when nothing tells them apart", () => {
    const found = findItems({ index: INDEX.texas, limit: 10, typed: "5.3A" });

    expect(new Set(found.map(({ subjects }) => subjects[0]))).toStrictEqual(
      new Set(["english", "math", "science"]),
    );
  });
});

describe("official items", () => {
  it("puts every one in a grade and subject its place has, or no class could find it", () => {
    const place = findPlace({ code: "BR" });
    const grades = new Set(place.stages.flatMap((stage) => stage.grades.map(({ key }) => key)));
    const subjects = new Set(place.subjects.map(({ key }) => key));
    const items = [...(base?.items ?? []), ...(computing?.items ?? [])];

    const lost = items.filter(
      (item) =>
        item.grades.length === 0 ||
        item.subjects.length === 0 ||
        item.grades.some((grade) => !grades.has(grade)) ||
        item.subjects.some((subject) => !subjects.has(subject)),
    );

    expect(items.filter(({ teachable }) => teachable)).toHaveLength(1721);
    expect(lost).toStrictEqual([]);
  });

  it("keeps the publisher's words to itself where the license doesn't let us show them", () => {
    const item = { code: "5-PS1-1", shortTitle: "Tiny particles", text: "Develop a model" };
    const source = "https://example.com/standards";

    expect(showCurriculumItem({ framework: { source, textUse: "own-words" }, item })).toStrictEqual(
      { code: "5-PS1-1", link: source, text: null, title: "Tiny particles" },
    );

    expect(showCurriculumItem({ framework: { source, textUse: "show" }, item }).text).toBe(
      item.text,
    );
  });
});

describe("the titles we show beside BNCC codes", () => {
  const items = [...(base?.items ?? []), ...(computing?.items ?? [])].filter(
    ({ teachable }) => teachable,
  );

  it("fit on one line of a list", () => {
    const long = items.filter(({ shortTitle }) => !shortTitle || shortTitle.length > 50);

    expect(long.map(({ code }) => code)).toStrictEqual([]);
  });

  it("are never the same for two codes a teacher picks between", () => {
    const listed = items.flatMap(({ code, grades, shortTitle, subjects }) =>
      grades.flatMap((grade) =>
        subjects.map((subject) => ({ code, key: `${grade} ${subject} ${shortTitle}` })),
      ),
    );

    const alike = [...Map.groupBy(listed, ({ key }) => key).values()].filter(
      ({ length }) => length > 1,
    );

    expect(alike).toStrictEqual([]);
  });
});
