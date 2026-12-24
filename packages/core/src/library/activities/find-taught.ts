import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { stepsOfVersion } from "../lessons/lesson-versions";
import { parseStepContent } from "../steps/contract/step-contract";

const MAX_TAUGHT_CHARACTERS = 6000;

function teachingText(step: { content: unknown; kind: string }): string | null {
  if (step.kind === "explanation") {
    const content = parseStepContent("explanation", step.content);
    return [content.title, content.text].filter(Boolean).join(": ");
  }

  if (step.kind === "workedExample") {
    const content = parseStepContent("workedExample", step.content);
    return [content.problem, ...content.steps.map((item) => item.text), content.result].join(" ");
  }

  return null;
}

/** The lesson's teaching screens before this one, on its skill, for a hint or feedback. */
export async function findTaught({
  lessonId,
  position,
  skillId,
  version,
}: {
  lessonId: string;
  position: number;
  skillId: string | null;
  version: number;
}): Promise<string[]> {
  const steps = await prisma.orm.public.Step.where(stepsOfVersion(version))
    .where((step) =>
      and(
        step.kind.in(["explanation", "workedExample"]),
        step.lessonId.eq(lessonId),
        step.position.lt(position),
      ),
    )
    .with(
      (rows) =>
        skillId && rows.where((step) => or(step.skillId.eq(skillId), step.skillId.isNull())),
    )
    .orderBy((step) => step.position.asc())
    .select("content", "kind")
    .all();

  const texts = steps.flatMap((step) => teachingText(step) ?? []);
  const kept: string[] = [];
  let length = 0;

  for (const text of texts.toReversed()) {
    if (length + text.length > MAX_TAUGHT_CHARACTERS) {
      break;
    }

    kept.unshift(text);
    length += text.length;
  }

  return kept;
}
