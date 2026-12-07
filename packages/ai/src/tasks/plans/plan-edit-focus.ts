import { type FocusPart, joinPartsByArea, toPartName } from "./focus-part-names";
import { listNamedSubjects, matchAreas } from "./plan-edit-areas";

/** `subject`: the notice heading its topics fall under in its area, when the notice has headings. */
export type PlanEditSkill = { area: string; name: string; skillId: string; subject?: string };

export type RawFocusPart = { area: string; name: string; skills: string[] };

export type FocusOperation = { areas: string[]; kind: "focusAreas"; parts?: FocusPart[] };

type FocusContext = {
  areas: readonly string[];
  language?: string;
  request?: string;
  skills?: readonly PlanEditSkill[];
  summary?: string;
};

export function toSkillKey(index: number): string {
  return `K${index + 1}`;
}

/** A part left with no skills is dropped, so its area is focused whole. */
function toFocusParts({
  areas,
  context,
  parts,
}: {
  areas: readonly string[];
  context: FocusContext;
  parts: readonly RawFocusPart[];
}): FocusPart[] {
  const skills = context.skills ?? [];
  const byKey = new Map(skills.map((skill, index) => [toSkillKey(index), skill]));

  const named = parts.flatMap((part) => {
    const [area] = matchAreas({ areas: context.areas, values: [part.area] });
    const name = toPartName(part.name);

    const skillIds = [
      ...new Set(
        part.skills.flatMap((key) => {
          const skill = byKey.get(key.trim());
          return skill && skill.area === area ? [skill.skillId] : [];
        }),
      ),
    ];

    return area && areas.includes(area) && name && skillIds.length > 0
      ? [{ area, name, skillIds }]
      : [];
  });

  return joinPartsByArea({ language: context.language, parts: named });
}

/** The model can take "mais história" for all of Ciências Humanas: the subjects named narrow it. */
function toNamedSubjectParts({
  areas,
  context,
  parts,
}: {
  areas: readonly string[];
  context: FocusContext;
  parts: readonly FocusPart[];
}): FocusPart[] {
  return areas.flatMap((area) => {
    const own = (context.skills ?? []).filter((skill) => skill.area === area && skill.subject);

    const named = listNamedSubjects({
      area,
      areas: context.areas,
      request: context.request ?? "",
      subjects: [...new Set(own.flatMap((skill) => (skill.subject ? [skill.subject] : [])))],
      summary: context.summary ?? "",
    });

    return parts.some((part) => part.area === area)
      ? []
      : named.map((subject) => ({
          area,
          name: subject,
          skillIds: own.filter((skill) => skill.subject === subject).map((skill) => skill.skillId),
        }));
  });
}

/** A focus always says its parts, none for whole areas, so it replaces an earlier focus's parts. */
export function toFocusOperation({
  areas: rawAreas,
  context,
  parts: rawParts,
}: {
  areas: readonly string[] | null;
  context: FocusContext;
  parts: readonly RawFocusPart[] | null;
}): FocusOperation | null {
  const areas = matchAreas({ areas: context.areas, values: rawAreas });
  const parts = toFocusParts({ areas, context, parts: rawParts ?? [] });

  const named = joinPartsByArea({
    language: context.language,
    parts: toNamedSubjectParts({ areas, context, parts }),
  });

  return areas.length > 0 ? { areas, kind: "focusAreas", parts: [...parts, ...named] } : null;
}
