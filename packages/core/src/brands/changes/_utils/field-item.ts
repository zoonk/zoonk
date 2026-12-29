import { OpeningSection } from "@zoonk/db/enums";
import { z } from "zod";
import { FIELD_PARTS, type ReviewItem, type ReviewPart } from "./review-item";
import { changesLine, readScreen } from "./screen-lines";

const PARTS: ReadonlySet<string> = new Set(FIELD_PARTS);

function isPart(field: string): field is ReviewPart {
  return PARTS.has(field);
}

function isPlain(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isList(field: string): field is OpeningSection | "languages" | "links" {
  return field === "languages" || field === "links" || Object.hasOwn(OpeningSection, field);
}

/** An amount reads as the words it's written in. */
function toWords(value: unknown): unknown {
  return typeof value === "number" ? String(value) : value;
}

export function toFieldItem(field: string, was: unknown, is: unknown): ReviewItem[] {
  const [before, after] = [toWords(was), toWords(is)];
  const part = isPart(field) ? field : null;

  if (isList(field) && (Array.isArray(before) || Array.isArray(after))) {
    const listed = z.array(z.string()).nullable();

    return [
      {
        after: listed.parse(after) ?? [],
        before: listed.parse(before) ?? [],
        kind: "list",
        of: field,
      },
    ];
  }

  if (isPlain(before) && isPlain(after)) {
    return [{ after, before, kind: "field", part }];
  }

  const { drawing, hasUnseen, lines } = readScreen({ after, before });
  const changed = lines.filter((line) => changesLine(line));

  return [
    ...changed.map((line) => ({
      after: line.after,
      before: line.before,
      kind: "field" as const,
      part,
    })),
    ...(drawing || hasUnseen || changed.length === 0 ? [{ kind: "unseen" as const }] : []),
  ];
}
