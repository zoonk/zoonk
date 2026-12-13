import { matchAreasToSubjects } from "./match-areas";
import { namesMatch } from "./name-match";

type Subject = { name: string; shortName?: string | null };

export function subjectLabels({
  areas,
  subjects,
  matches = matchAreasToSubjects({ areas, subjects }),
}: {
  areas: readonly string[];
  subjects: readonly Subject[];
  matches?: ReadonlyMap<string, number>;
}) {
  const bySubject = Map.groupBy([...new Set(areas)], (area) => matches.get(area));

  const labels = subjects.map(({ name, shortName }, index) => {
    const own = bySubject.get(index) ?? [];
    const area = own.length === 1 ? own[0] : null;
    return shortName ?? (area && area.length < name.length && namesMatch(area, name) ? area : name);
  });

  const taken = new Set(subjects.map(({ name }) => name));

  const unique = labels.map((label, index) =>
    taken.has(label) || labels.indexOf(label) !== labels.lastIndexOf(label)
      ? (subjects[index]?.name ?? label)
      : label,
  );

  const names = new Map(subjects.map(({ name }, index) => [name, unique[index] ?? name]));

  return (area: string): string => {
    const known = names.get(area);

    if (known) {
      return known;
    }

    const index = matches.get(area) ?? matchAreasToSubjects({ areas: [area], subjects }).get(area);
    const label = index === undefined ? area : (unique[index] ?? area);
    names.set(area, label);
    return label;
  };
}

export type SubjectLabel = ReturnType<typeof subjectLabels>;
