import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintContent } from "./blueprint-contract";

type Structure = BlueprintContent["structure"];
type Subject = Structure["subjects"][number];

export function listScoredParts(structure: Structure) {
  return structure.mock?.scoring.parts ?? [];
}

export const LABEL_PATTERN = /\((?<label>[^()]+)\)\s*$/u;
const PIECE_SEPARATOR = /\s*(?::|\s[-–—]\s)\s*/u;

/**
 * How the page may write a part: "Alan Yeterlilik Testleri (AYT)", its name or its label, and each
 * piece of "2ª Fase: Prova de Conhecimentos Específicos".
 */
function listPartWritings(part: string): string[] {
  const label = LABEL_PATTERN.exec(part)?.groups?.label?.trim() ?? "";
  const name = part.replace(LABEL_PATTERN, "").trim();
  const pieces = name.split(PIECE_SEPARATOR);
  const writings = [part, name, label, ...(pieces.length > 1 ? pieces : [])];

  return [...new Set(writings.map((writing) => writing.trim()))].filter(
    (writing) => writing.length > 0,
  );
}

export function listSubjectNames(subject: Subject): string[] {
  return [subject.name, subject.shortName ?? ""].filter((name) => name.length > 0);
}

/**
 * Each way of writing a part that names only that part and no subject, since a test named after its
 * subject (a redação) is read as the subject.
 */
export function mapPartWritings(structure: Structure): Map<string, string> {
  const subjectNames = new Set(
    structure.subjects
      .flatMap((subject) => listSubjectNames(subject))
      .map((name) => normalizeString(name)),
  );

  const parts = new Set([
    ...structure.subjects.flatMap((subject) => listSubjectGroups(subject)),
    ...listScoredParts(structure).map((scored) => scored.name),
  ]);

  const owners = Map.groupBy(
    [...parts].flatMap((part) =>
      listPartWritings(part)
        .filter((writing) => !subjectNames.has(normalizeString(writing)))
        .map((writing) => ({ part, writing })),
    ),
    ({ writing }) => writing,
  );

  return new Map(
    [...owners].flatMap(([writing, items]) => {
      const named = new Set(items.map((item) => item.part));
      const [only] = named;
      return named.size === 1 && only ? [[writing, only]] : [];
    }),
  );
}
