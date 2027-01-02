import { GiveOwn } from "@/components/work/give-own";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getGivePath, getPiecePath } from "@/lib/school-paths";
import { getSharedTask } from "@zoonk/core/schools/library/shared-tasks";
import { getRubrics, getWritingIdeas } from "@zoonk/core/schools/work/get-texts-to-give";
import { getToGive } from "@zoonk/core/schools/work/get-to-give";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

/** Something in the teacher's own words, or that starts from what the library has to write. */
export async function OwnWork({
  make,
  taskId,
  ...to
}: {
  classId: string;
  classSubjectId: string;
  /** Whom the teacher came here for, by person. */
  forIds: string[];
  make: "file" | "writing";
  taskId?: string;
}) {
  const { classSubjectId } = to;
  const t = await getExtracted();

  const [toGive, rubrics, ideas, task] = await Promise.all([
    getToGive({ classSubjectId }),
    make === "writing" ? getRubrics({ classSubjectId }) : null,
    make === "writing" ? getWritingIdeas({ classSubjectId }) : [],
    taskId ? getSharedTask(taskId) : null,
  ]);

  if (taskId && !task) {
    notFound();
  }

  return (
    <GiveOwn
      {...to}
      back={
        task
          ? {
              href: getPiecePath({
                itemId: task.itemId,
                piece: "activity",
                subjectId: classSubjectId,
              }),
              label: task.content.title,
            }
          : {
              href: getGivePath({
                classId: to.classId,
                personIds: to.forIds,
                subjectId: classSubjectId,
              }),
              label: t("Give work"),
            }
      }
      given={readyOrMissing(toGive) ?? notFound()}
      ideas={ideas}
      key={`${make}:${taskId}`}
      make={make}
      rubrics={rubrics && readyOrMissing(rubrics)}
      taskId={taskId}
      task={task?.content ?? null}
    />
  );
}
