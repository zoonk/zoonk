import "server-only";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type AssembledLesson } from "./assemble-drawn-lesson";
import { type Endings, cardSheet, firstSheet, rulerSheet } from "./crop-lesson";
import { type DrawingArea } from "./drawing-contract";
import { type DrawnExplanation } from "./drawn-contract";
import { type Stage } from "./page/open-stage";
import { type Shown } from "./page/sheet";
import { type RecordedDrawing, lastPicture, stateKey } from "./program/record-drawing";

export type LessonPicture = { name: string; png: Buffer };

function lookAt(markup: string, { height, width, x, y }: DrawingArea): string {
  const place = [
    ["left", x],
    ["top", y],
    ["width", width],
    ["height", height],
  ].map(([side, size]) => `${String(side)}:${String(size)}px`);

  return `<div style="position:relative">${markup}<div style="position:absolute;box-sizing:border-box;border:2px dashed #b0106f;border-radius:14px;${place.join(";")}"></div></div>`;
}

/** The drawing at each moment of one screen, its wrong answers included, with what's said there. */
function momentsOf(drawn: DrawnExplanation, recorded: RecordedDrawing): Shown[] {
  const places = Object.values(recorded.places);

  const at = (place: number | undefined, label: string, touched: readonly string[] = []) => ({
    label,
    markup: recorded.pictures[places[place ?? -1]?.picture ?? -1] ?? "",
    touched,
  });

  const endOf = (place: number | undefined, label: string) => {
    const found = places[place ?? -1];
    return { label, markup: recorded.pictures[(found && lastPicture(found)) ?? -1] ?? "" };
  };

  switch (drawn.kind) {
    case "still": {
      const shown = at(drawn.place, drawn.text);
      return [drawn.look ? { ...shown, markup: lookAt(shown.markup, drawn.look) } : shown];
    }

    case "try": {
      const { ask, misses, moves, other, press, start, text = "", works } = drawn;
      const touched = (places[start]?.moves ?? []).map(({ id }) => id);

      return [
        at(
          start,
          `${text} ${ask} [${press}]`,
          touched.filter((id) => !moves || moves.includes(id)),
        ),
        endOf(works.places[0], `RIGHT: ${works.word}. ${works.line}`),
        ...misses.map((miss) => endOf(miss.places[0], `WRONG: ${miss.word}. ${miss.line}`)),
        ...(other ? [{ label: `ANYTHING ELSE: ${other.word}. ${other.line}`, markup: "" }] : []),
      ];
    }

    case "tool":
    case "uses":
      return [];
    case "watch":
      return [
        at(drawn.start, `${drawn.text} [${drawn.press}]`),
        endOf(drawn.place, `${drawn.word}. ${drawn.after}`),
      ];

    default:
      return drawn satisfies never;
  }
}

function endingsOf({
  drawing: { book, words },
  recorded,
}: Pick<AssembledLesson, "drawing"> & { recorded: RecordedDrawing }): Endings {
  const keys = Object.keys(recorded.places);

  return {
    book,
    ids: words.cases.map(({ id }) => id),
    places: words.cases.map(({ state }) => keys.indexOf(stateKey({ ...recorded.start, ...state }))),
    recorded,
  };
}

function nightSheet(lesson: DrawnLesson, recorded: RecordedDrawing, stage: Stage) {
  const ends = lesson.cases.map(({ name, state }) => {
    const place = recorded.places[stateKey({ ...recorded.start, ...state })];
    const picture = place ? lastPicture(place) : null;
    return { label: name, markup: (picture !== null && recorded.pictures[picture]) || "" };
  });

  return stage.shoot(ends, { columns: 2, scheme: "dark" });
}

/**
 * What a person sees as they play the lesson, one picture for each screen with a drawing, then what
 * decides its small copies: the cases on a ruler, and as they come out in the last question.
 */
export async function photographLesson({
  assembled: { drawing, screens },
  recorded,
  stage,
}: {
  assembled: AssembledLesson;
  recorded: RecordedDrawing;
  stage: Stage;
}): Promise<{ found: string[]; pictures: LessonPicture[] }> {
  const { parts, words } = drawing;
  const endings = endingsOf({ drawing, recorded });

  const played = screens.flatMap(({ content, kind }, index) => {
    const drawn = kind === "explanation" ? content.drawn : undefined;
    const moments = drawn ? momentsOf(drawn, recorded) : [];
    const number = String(index + 1).padStart(2, "0");
    return drawn && moments.length > 0 ? [{ moments, name: `${number}-${drawn.kind}` }] : [];
  });

  const shot = await Promise.all(
    played.map(async ({ moments, name }) => ({
      name,
      png: await stage.shoot(moments, { columns: Math.min(2, moments.length) }),
    })),
  );

  const [found, first, ruler, small, night] = await Promise.all([
    stage.hints(played.flatMap(({ moments }) => moments.map(({ markup }) => markup))),
    firstSheet(endings, words, stage),
    rulerSheet(endings, words, stage),
    cardSheet({ endings, lesson: words, parts: parts?.parts ?? {}, stage }),
    nightSheet(words, recorded, stage),
  ]);

  return {
    found,
    pictures: [
      ...shot,
      ...(first ? [{ name: "looks-on-a-ruler", png: first }] : []),
      { name: "cases-on-a-ruler", png: ruler },
      { name: "cases-small", png: small },
      { name: "cases-at-night", png: night },
    ],
  };
}
