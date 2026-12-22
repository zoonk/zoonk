import { type LessonVisual, lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { type MaterialPage } from "../sources/material-pages";
import { listWrittenNumbers, parseWrittenNumber } from "../sources/written-numbers";

/** Fewer could be on a page by chance. */
const MIN_NUMBERS = 3;

type Drawn = Exclude<LessonVisual, { kind: "timeline" }>;

function readDrawn(visual: Drawn): { labels: string[]; values: number[] } {
  switch (visual.kind) {
    case "chart":
      return {
        labels: visual.categories,
        values: visual.series.flatMap((series) => series.values),
      };
    case "map": {
      const regions = visual.classes.flatMap((entry) => entry.regions);

      return {
        labels: regions.map((region) => region.name),
        values: regions.flatMap((region) => region.value ?? []),
      };
    }
    case "plot": {
      const points = visual.series.flatMap((series) => series.points);

      return {
        labels: points.flatMap((point) => point.label ?? []),
        values: points.flatMap((point) => [point.x, point.y]),
      };
    }
    default:
      return visual satisfies never;
  }
}

/** The page that holds every one of them, so they were read there and not made up. */
function findPage({
  labels,
  pages,
  values,
}: {
  labels: readonly string[];
  pages: readonly MaterialPage[];
  values: readonly number[];
}): MaterialPage | undefined {
  if (new Set(values).size < MIN_NUMBERS) {
    return undefined;
  }

  return pages.find((page) => {
    const text = normalizeString(page.text);
    const written = new Set(listWrittenNumbers(page.text).map((item) => parseWrittenNumber(item)));

    return (
      values.every((value) => written.has(value)) &&
      labels.every((label) => text.includes(normalizeString(label)))
    );
  });
}

function listNumbersIn(value: unknown): number[] {
  if (typeof value === "number") {
    return [value];
  }

  return value !== null && typeof value === "object"
    ? Object.values(value).flatMap((entry) => listNumbersIn(entry))
    : [];
}

/**
 * A lesson built from someone's own files may show their numbers, and calling those "example
 * numbers, not real data" tells them their notes are made up. A drawing whose labels and values are
 * all on one page names that file; an activity's numbers stop being called an example.
 */
export function withOwnNumbers({
  content,
  pages,
}: {
  content: object;
  pages: readonly MaterialPage[];
}): object {
  if (pages.length === 0) {
    return content;
  }

  if ("visual" in content && content.visual) {
    const visual = lessonVisualSchema.safeParse(content.visual).data;

    if (!visual || visual.kind === "timeline" || visual.drawnFrom) {
      return content;
    }

    const page = findPage({ ...readDrawn(visual), pages });
    return page ? { ...content, visual: { ...visual, fileId: page.sourceId } } : content;
  }

  if ("data" in content && isJsonObject(content.data) && "isExample" in content.data) {
    const { data: _example, ...own } = content;
    const values = listNumbersIn("fields" in own ? own.fields : null);
    return findPage({ labels: [], pages, values }) ? own : content;
  }

  return content;
}
