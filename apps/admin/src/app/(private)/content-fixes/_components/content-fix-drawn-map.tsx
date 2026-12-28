import { Prose } from "@/components/content-words";
import { drawingOfScreens } from "@zoonk/core/library/drawings/drawing-of-screens";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { isSameScreen } from "@zoonk/core/library/drawings/same-screen";
import { type SavedLessonMap, readSavedLessonMap } from "@zoonk/core/library/lessons/lesson-map";
import { SmallCopy } from "./content-fix-drawn-screen";
import { type ReviewDrawings, type ScreenSnapshot, type StoredScreens } from "./screen-list";

function readSide(snapshot: ScreenSnapshot, drawings: ReviewDrawings) {
  const map = readSavedLessonMap(snapshot.summary);
  const drawing = drawings.get(drawingOfScreens(snapshot.screens) ?? "");
  return map && drawing ? { drawing, map } : null;
}

function toScreen({ drawing, map }: { drawing: LessonDrawing; map: SavedLessonMap }) {
  return { book: drawing, content: map };
}

/** The map as the lesson ends on it: each idea, and its cases drawn small. */
function DrawnMap({ drawing, map }: { drawing: LessonDrawing; map: SavedLessonMap }) {
  return (
    <>
      <Prose>{map.what ?? null}</Prose>
      <ul className="flex flex-col gap-3">
        {map.ideas.map(({ about, cases = [], label, text }) => (
          <li className="flex flex-col gap-1" key={label ?? text}>
            <span className="font-medium">{label}</span>
            <span>{text}</span>
            <span className="text-muted-foreground">{about}</span>
            {cases.map(({ line, part, place, realName, word }) => (
              <span className="flex items-center gap-3" key={`${String(place)} ${word}`}>
                <SmallCopy drawing={drawing} part={part} place={place} />
                <span className="min-w-0">
                  <span className="block font-medium">{word}</span>
                  {realName && <span className="block">{realName}</span>}
                  <span className="text-muted-foreground block">{line}</span>
                </span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The map a lesson drawn again ends on, whole on both sides. Nothing when it says and shows the same. */
export function DrawnMapChange({
  change,
  drawings,
  lang,
}: {
  change: StoredScreens;
  drawings: ReviewDrawings;
  lang?: string;
}) {
  const before = readSide(change.before, drawings);
  const after = readSide(change.after, drawings);

  if (!before || !after || isSameScreen(toScreen(before), toScreen(after))) {
    return null;
  }

  const sides = [
    { label: "Before", side: before },
    { label: "After", side: after },
  ];

  return (
    <li className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Map at the end</h3>
      <div className="grid gap-3 md:grid-cols-2">
        {sides.map(({ label, side }) => (
          <div className="flex min-w-0 flex-col gap-1" key={label}>
            <span className="text-muted-foreground text-xs">{label}</span>
            <div
              className="flex flex-1 flex-col gap-3 rounded-lg border px-3 py-2 text-sm leading-6"
              lang={lang}
            >
              <DrawnMap {...side} />
            </div>
          </div>
        ))}
      </div>
    </li>
  );
}
