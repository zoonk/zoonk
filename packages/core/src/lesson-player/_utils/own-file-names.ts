import "server-only";
import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { and, prisma } from "@zoonk/db";
import { toFileName } from "../../library/sources/source-limits";
import { type PlayableLibraryStep } from "../playable-lesson";

type FileNames = ReadonlyMap<string, string>;

function getFileId(visual: LessonVisual | null | undefined): string | null {
  return visual && visual.kind !== "timeline" ? (visual.fileId ?? null) : null;
}

function nameFile<T extends { visual?: LessonVisual | null }>(content: T, names: FileNames): T {
  const fileName = names.get(getFileId(content.visual) ?? "");
  return fileName ? { ...content, visual: { ...content.visual, fileName } } : content;
}

function nameStepFile<T extends PlayableLibraryStep>(step: T, names: FileNames): T {
  return "content" in step && "visual" in step.content
    ? { ...step, content: nameFile(step.content, names) }
    : step;
}

/**
 * Names a learner's own file under what was drawn from it, for the lesson on their own screen. A
 * lesson stores only the file's id, so nothing else that reads its screens (a tutor, a connected
 * tool, a company, a copy) can hold the name, and a file that isn't theirs stays unnamed.
 */
export async function withOwnFileNames({
  steps,
  userId,
}: {
  steps: PlayableLibraryStep[];
  userId: string;
}): Promise<PlayableLibraryStep[]> {
  const ids = steps.flatMap((step) =>
    "content" in step && "visual" in step.content ? (getFileId(step.content.visual) ?? []) : [],
  );

  if (ids.length === 0) {
    return steps;
  }

  const files = await prisma.orm.public.Source.where((row) =>
    and(row.id.in(ids), row.ownerId.eq(userId)),
  ).all();

  const names = new Map(files.map((file) => [file.id, toFileName(file)]));

  return steps.map((step) => nameStepFile(step, names));
}
