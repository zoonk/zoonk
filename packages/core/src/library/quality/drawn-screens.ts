import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { drawActivityData } from "../activities/activity-data";
import { type ConvertedScreen } from "../steps/written-screens";
import { drawWrittenVisual, listDrawnSources } from "./_utils/drawn-visuals";
import { type DataTables } from "./_utils/table-cells";

type WithDrawnVisual<SCREEN> = SCREEN extends { visual: unknown }
  ? Omit<SCREEN, "visual"> & { visual: LessonVisual | null }
  : SCREEN;

export type DrawnScreen = WithDrawnVisual<WrittenScreen>;

export type DrawnLesson = Omit<WrittenLesson, "screens"> & { screens: DrawnScreen[] };

type ScreenDrawing = { problems: string[]; screen: DrawnScreen; tables: ConfirmedDataTable[] };

/** Activity content stays JSON text, so a drawn one is written back the way the writer sent it. */
function drawActivityJson({
  content,
  tables,
  template,
}: {
  content: string;
  tables: DataTables;
  template: string;
}): { content: string; problems: string[]; table: ConfirmedDataTable | null } {
  const parsed = parseJsonOrNull(content);

  if (parsed === null || typeof parsed !== "object") {
    return { content, problems: [], table: null };
  }

  const drawn = drawActivityData({ content: { ...parsed, template }, tables });

  return {
    content: drawn.problems.length === 0 && drawn.table ? JSON.stringify(drawn.content) : content,
    problems: drawn.problems,
    table: drawn.table,
  };
}

export function drawScreen({
  screen,
  tables,
}: {
  screen: WrittenScreen;
  tables: DataTables;
}): ScreenDrawing {
  if (screen.kind === "activity") {
    const drawn = drawActivityJson({ content: screen.content, tables, template: screen.template });

    return {
      problems: drawn.problems,
      screen: { ...screen, content: drawn.content },
      tables: drawn.table ? [drawn.table] : [],
    };
  }

  if (screen.kind === "mathCheck") {
    return { problems: [], screen, tables: [] };
  }

  const visual = screen.visual ? drawWrittenVisual({ tables, visual: screen.visual }) : null;

  const explore =
    screen.kind === "explanation" && screen.explore
      ? drawActivityJson({ ...screen.explore, tables })
      : null;

  const drawnScreen: DrawnScreen =
    screen.kind === "explanation"
      ? {
          ...screen,
          explore:
            screen.explore && explore ? { ...screen.explore, content: explore.content } : null,
          visual: visual?.visual ?? null,
        }
      : { ...screen, visual: visual?.visual ?? null };

  return {
    problems: [...(visual?.problems ?? []), ...(explore?.problems ?? [])],
    screen: drawnScreen,
    tables: [visual?.table, explore?.table].filter(
      (table) => table !== null && table !== undefined,
    ),
  };
}

/**
 * Fills every chart, plot and activity a writer drew from a `DATA` table with that table's values
 * and source, before the lesson's other checks read it. Problems are per screen.
 */
export function drawLessonScreens({
  lesson,
  tables,
}: {
  lesson: WrittenLesson;
  tables: DataTables;
}): { drawings: ScreenDrawing[]; lesson: DrawnLesson } {
  const drawings = lesson.screens.map((screen) => drawScreen({ screen, tables }));

  return { drawings, lesson: { ...lesson, screens: drawings.map((drawing) => drawing.screen) } };
}

export function withDrawnSources({
  converted,
  tables,
}: {
  converted: ConvertedScreen;
  tables: Parameters<typeof listDrawnSources>[0];
}): ConvertedScreen {
  return converted.ok && tables.length > 0
    ? { ...converted, sources: listDrawnSources(tables) }
    : converted;
}
