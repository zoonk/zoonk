import {
  type ActivityContentFor,
  type ActivityReadings,
} from "@zoonk/core/library/activities/activity-templates";
import { useExtracted } from "next-intl";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";

function WritingTitle({ id, observation }: { id: string; observation?: string | null }) {
  const t = useExtracted();
  return <LessonQuestion id={id}>{observation || t("Result")}</LessonQuestion>;
}

function Example({ content }: { content: ActivityContentFor<"shortWriting"> }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-1 wrap-anywhere">
      <p className="text-muted-foreground text-sm">{t("Example")}</p>
      {content.fields.parts.map(({ id, sample }) => (
        <p key={id}>{sample}</p>
      ))}
    </div>
  );
}

export function writingResult(
  content: ActivityContentFor<"shortWriting">,
  readings?: ActivityReadings,
) {
  const feedback = readings?.kind === "shortWriting" ? readings.feedback : undefined;

  return {
    feedback: (explanation: React.ReactNode) =>
      feedback ? (
        <LessonBody>{feedback.suggestion}</LessonBody>
      ) : (
        <>
          <Example content={content} />
          {explanation}
        </>
      ),
    title: (id: string) => <WritingTitle id={id} observation={feedback?.observation} />,
  };
}
