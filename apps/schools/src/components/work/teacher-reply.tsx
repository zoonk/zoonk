import { getLessonPath, getPracticePath } from "@/lib/school-paths";
import { type OwnReply } from "@zoonk/core/schools/work/see-own-reply";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup, ListRow, ListRowContent } from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { RotateCcwIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { TeacherWords } from "./teacher-words";

/** A teacher's words about a lesson or practice, over the answers they read. */
export async function TeacherReply({
  assignmentId,
  reply: { answers, from, isDone, kind, words },
}: {
  assignmentId: string;
  reply: Omit<OwnReply, "lessonId" | "title">;
}) {
  const t = await getExtracted();

  return (
    <>
      <TeacherWords from={from} label={t("Your teacher wrote")}>
        {words}
      </TeacherWords>
      {answers.length > 0 && (
        <ListGroup>
          {answers.map(({ id, isRight, question, text }) => (
            <ListRow key={id}>
              <span className="flex h-lh shrink-0 items-center py-7">
                {isRight ? (
                  <>
                    <DoneMark />
                    <span className="sr-only">{t("Right")}</span>
                  </>
                ) : (
                  <>
                    <RotateCcwIcon aria-hidden="true" className="text-warning size-4" />
                    <span className="sr-only">{t("To see again")}</span>
                  </>
                )}
              </span>
              <ListRowContent className="py-4">
                <span className="text-muted-foreground text-sm">{question}</span>
                <span className="text-base wrap-anywhere whitespace-pre-line">{text}</span>
              </ListRowContent>
            </ListRow>
          ))}
        </ListGroup>
      )}
      {!isDone && (
        <BottomBar>
          <EnterLink
            href={kind === "lesson" ? getLessonPath(assignmentId) : getPracticePath(assignmentId)}
          >
            {t({
              description: "[start-button] Begins a lesson, a practice or a task.",
              message: "Start",
            })}
          </EnterLink>
        </BottomBar>
      )}
    </>
  );
}
