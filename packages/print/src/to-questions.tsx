import { type ClassQuestions } from "@zoonk/ai/tasks/schools/school-class-schema";
import { ClassFigureView } from "./class-figure";
import { type Question } from "./questions";

type Exercise = Pick<
  ClassQuestions["worksheet"]["exercises"][number],
  "figure" | "items" | "room" | "text"
>;

const LINES = 3;
const ITEM_LINES = 2;
const BOX_MM = 48;
const SQUARES_MM = 49;

/** An item with no answers to tick and no blank of its own needs room under it. */
function isOpen({ exercise, item }: { exercise: Exercise; item: Exercise["items"][number] }) {
  return exercise.room === "lines" && item.options.length === 0 && !item.text.includes("__");
}

/** A class's checked exercises as a worksheet asks them, each with the room its answer needs. */
export function toWorksheetQuestions({
  exercises,
  icons,
}: {
  exercises: readonly Exercise[];
  icons: React.ComponentProps<typeof ClassFigureView>["icons"];
}): Question[] {
  return exercises.map((exercise, index) => {
    const { figure, items, room, text } = exercise;
    const hasOwnRoom = items.some((item) => isOpen({ exercise, item }));

    return {
      drawing: figure && (
        <ClassFigureView figure={figure} icons={icons} id={`exercise-${index}`} label={text} />
      ),
      drawingRoom: { box: BOX_MM, lines: undefined, none: undefined, squares: SQUARES_MM }[room],
      drawsOnSquares: room === "squares",
      items: items.map((item) => ({
        lines: isOpen({ exercise, item }) ? ITEM_LINES : 0,
        options: item.options,
        text: item.text,
      })),
      lines: room === "lines" && !hasOwnRoom ? LINES : 0,
      text,
    };
  });
}
