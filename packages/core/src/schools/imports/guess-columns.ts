import { type GradeName } from "../places/read-grades";
import { type TableColumn, type TableRow } from "./find-tables";
import { type HeadingMeaning } from "./heading-words";
import { readClassName } from "./read-class-name";

const MOST = 0.7;

type Kind = "birthDate" | "class" | "email" | "letters" | "phone" | "rollNumber";

const SHAPES: Record<Exclude<Kind, "class">, RegExp> = {
  birthDate: /^\d{1,4}[-./]\d{1,2}[-./]\d{1,4}(?:[T ].*)?$|^\d{1,2}[-. ]\p{L}{3,}\.?[-. ]\d{2,4}$/u,
  email: /^\S+@\S+\.\S+$/u,
  letters: /^[^\d@]*\p{L}[^\d@]*$/u,
  phone: /^\+?[\d ().-]{7,}(?:[/,;].*)?$/u,
  rollNumber: /^\d{1,2}$/u,
};

function findKind({ grades, values }: { grades: GradeName[]; values: string[] }): Kind | null {
  const share = (test: (value: string) => boolean) =>
    values.length > 0 && values.filter((value) => test(value)).length >= values.length * MOST;

  const shape = (["birthDate", "email", "rollNumber", "phone"] as const).find((kind) =>
    share((value) => SHAPES[kind].test(value)),
  );

  if (shape) {
    return shape;
  }

  const isClass = share(
    (text) => (readClassName({ gradeText: "", grades, text })?.gradeKeys.length ?? 0) > 0,
  );

  if (isClass) {
    return "class";
  }

  return share((value) => SHAPES.letters.test(value)) ? "letters" : null;
}

/** "1. Ana" and "2 Ana" are names, and "6A" isn't. */
function toValue(cell: string | undefined): string {
  return (cell ?? "").replace(/^\d+(?:[-.)]\s*|\s+)(?=\p{L}{2})/u, "");
}

/** A list with nothing written on top of its columns, such as names someone pasted. */
export function guessColumns({
  grades,
  rows,
}: {
  grades: GradeName[];
  rows: TableRow[];
}): TableColumn[] {
  const width = Math.max(...rows.map(({ cells }) => cells.length));

  const kinds = Array.from({ length: width }, (_, index) => ({
    index,
    kind: findKind({
      grades,
      values: rows.map(({ cells }) => toValue(cells[index])).filter(Boolean),
    }),
  }));

  const letters = kinds.filter(({ kind }) => kind === "letters").map(({ index }) => index);
  const [nameAt, familyAt] = letters;

  const isOneWord = (index: number | undefined) =>
    index !== undefined &&
    rows.filter(({ cells }) => toValue(cells[index]).split(" ").length > 1).length <=
      rows.length * (1 - MOST);

  const hasTwoParts = familyAt === (nameAt ?? -1) + 1 && isOneWord(nameAt) && isOneWord(familyAt);

  const toWhat = ({ index, kind }: (typeof kinds)[number]): HeadingMeaning | null => {
    if (kind !== "letters") {
      return kind;
    }

    if (index === nameAt) {
      return hasTwoParts ? "givenName" : "name";
    }

    return hasTwoParts && index === familyAt ? "familyName" : null;
  };

  return kinds.map((column) => {
    const what = toWhat(column);

    return { heading: "", index: column.index, meaning: what && { nth: 1, of: "person", what } };
  });
}
