import { WRITING_KINDS, type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { readName } from "../places/read-name";
import { type ClassToGive } from "../work/given-to";
import { type RubricPoint } from "./rubric-point";
import { listRubricPoints } from "./rubrics";

type NamedPoint = Omit<RubricPoint, "code" | "key"> & { codes: readonly string[]; key: string };

type ForClass = Pick<ClassToGive, "ageOf" | "rules" | "schoolClass">;

/** Whom a class of several grades writes for: its oldest, as with everything it's given. */
export function getWritingGrade({ ageOf, schoolClass }: ForClass): {
  age: number | null;
  grade: string;
} {
  const [grade = ""] = schoolClass.gradeKeys.toSorted((a, b) => (ageOf(b) ?? 0) - (ageOf(a) ?? 0));
  return { age: ageOf(grade), grade };
}

/** Ours for each kind of text at a class's age, in the language it writes in. */
export function listReadyPoints(given: ForClass): { kind: WritingKind; points: NamedPoint[] }[] {
  const { age } = getWritingGrade(given);
  const { languages } = given.rules;
  const [language = "en"] = languages;
  const say = (name: Record<string, string>) => readName({ language, languages, name });

  return age === null
    ? []
    : WRITING_KINDS.map((kind) => ({
        kind,
        points: listRubricPoints({ age, kind }).map(
          ({ codes, criterion, description, key, steps }) => ({
            codes,
            criterion: say(criterion),
            description: say(description),
            key,
            steps: steps.map((step) => say(step)),
          }),
        ),
      }));
}

/**
 * A point keeps our key only while what each step asks for is ours, since a level of anything else can't be put
 * together with it. What a page sends is only a claim, so it's asked of our own words.
 */
export function keepReadyKey({
  point: { description, key, steps },
  ready,
}: {
  point: RubricPoint;
  ready: readonly { points: readonly NamedPoint[] }[];
}): string | null {
  const own = ready.flatMap(({ points }) => points).find((point) => point.key === key);

  const isOurs =
    own?.description === description &&
    own.steps?.length === steps?.length &&
    own.steps?.every((step, index) => step === steps?.[index]);

  return isOurs ? key : null;
}
