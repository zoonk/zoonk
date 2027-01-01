import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { StepFrame } from "@zoonk/ui/components/step-frame";

const PICTURE_SIZE = 144;

/**
 * One question that fills the screen, as its title. Its answers are `Doors`, or a field with one button pinned under it
 * (`bar`). A question asked inside the app's frame is a `PlaceChildPage` with the same answers.
 */
export function QuestionPage({
  art,
  bar,
  children,
  line,
  picture = null,
  title,
  top,
  wide,
}: {
  /** In the picture's place, such as a class's circle. */
  art?: React.ReactNode;
  bar?: React.ReactNode;
  children?: React.ReactNode;
  /** One more fact, for a question that needs it. */
  line?: React.ReactNode;
  picture?: LessonIcon | null;
  title: React.ReactNode;
  /** The way back or ✕, and how far along it is. */
  top?: React.ReactNode;
  /** Room for a row of pictures on a computer. */
  wide?: boolean;
}) {
  return (
    <StepFrame bar={bar} data-slot="question-page" top={top} wide={wide}>
      <div className="flex flex-col items-center gap-4 text-center">
        {art}
        {picture && (
          <LessonPicture className="size-24 lg:size-36" picture={picture} size={PICTURE_SIZE} />
        )}
        <PageTitle variant="headline">{title}</PageTitle>
        {line && <p className="text-muted-foreground text-base text-pretty">{line}</p>}
      </div>
      {children}
    </StepFrame>
  );
}
