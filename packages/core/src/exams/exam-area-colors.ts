import { hashSeed } from "@zoonk/utils/seeded-random";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type ExamStructure } from "../library/exams/blueprint-contract";
import { getSkillArea } from "../plans/planner/graph-areas";
import { type PlanGraph } from "../plans/planner/plan-state";
import { matchAreasToSubjects } from "./_utils/match-areas";

const AREA_COLOR_KEYS = [
  "languages",
  "general",
  "geography",
  "health",
  "business",
  "math",
  "history",
  "tech",
] as const;

export const examAreaColorKeySchema = z
  .enum(AREA_COLOR_KEYS)
  .meta({
    description: "The goal's shared exam-area color key. Use the matching client design token.",
    id: "ExamAreaColorKey",
  });

export type ExamAreaColorKey = z.infer<typeof examAreaColorKeySchema>;

export type ExamAreaColor = (name: string) => ExamAreaColorKey;

export type ColoredExamArea<Area> = Area & { colorKey: ExamAreaColorKey };

export function colorExamAreas<Area extends { name: string }>({
  areas,
  colorFor,
}: {
  areas: readonly Area[];
  colorFor: ExamAreaColor;
}): ColoredExamArea<Area>[] {
  return areas.map((area) => ({ ...area, colorKey: colorFor(area.name) }));
}

function preferredIndex(name: string): number {
  return hashSeed(name) % AREA_COLOR_KEYS.length;
}

function assignColors(names: readonly string[]): Map<string, ExamAreaColorKey> {
  const taken = new Set<number>();

  return new Map(
    names.map((name) => {
      const preferred = preferredIndex(name);

      const index =
        AREA_COLOR_KEYS.map((_, offset) => (preferred + offset) % AREA_COLOR_KEYS.length).find(
          (candidate) => !taken.has(candidate),
        ) ?? preferred;

      taken.add(index);
      return [name, AREA_COLOR_KEYS[index] ?? "general"];
    }),
  );
}

export function getExamAreaColor({
  graph,
  structure = null,
}: {
  graph: PlanGraph;
  structure?: ExamStructure | null;
}): ExamAreaColor {
  const areas = [...new Set(graph.skills.map((skill) => getSkillArea({ graph, skill })))]
    .filter(Boolean)
    .toSorted();

  const subjects = structure?.subjects ?? [];
  const matches = matchAreasToSubjects({ areas, subjects });
  const bySubject = Map.groupBy(areas, (area) => matches.get(area));

  const noticeNames = subjects.map(
    (subject, index) => bySubject.get(index)?.[0] ?? subject.shortName ?? subject.name,
  );

  const colors = assignColors([...new Set([...areas, ...noticeNames.toSorted()])]);

  const aliases = new Map(
    subjects.flatMap((subject, index) => {
      const color = colors.get(noticeNames[index] ?? "");

      return color
        ? [subject.name, subject.shortName].flatMap((name) =>
            name ? [[normalizeString(name), color] as const] : [],
          )
        : [];
    }),
  );

  const areaNames = new Map([...colors].map(([name, color]) => [normalizeString(name), color]));

  return (name) => {
    const normalized = normalizeString(name);

    return (
      colors.get(name) ??
      areaNames.get(normalized) ??
      aliases.get(normalized) ??
      AREA_COLOR_KEYS[preferredIndex(name)] ??
      "general"
    );
  };
}
