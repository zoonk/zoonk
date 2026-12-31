import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { StepFrame } from "@zoonk/ui/components/step-frame";

const PICTURE_SIZE = 128;

export type StepSchool = { color: string | null; crestUrl: string | null; name: string };

/** One question to a screen: whose school it is, the question, its answer, and one action pinned under it. */
export function StepPage({
  back,
  bar,
  children,
  picture = null,
  school,
  start,
  title,
}: Pick<React.ComponentProps<typeof StepFrame>, "bar" | "children" | "title"> & {
  back?: { href: string; label: string };
  /** What the step is about, over its question. */
  picture?: LessonIcon | null;
  school?: StepSchool;
  /** In place of `back`, for the question before on this same page. */
  start?: React.ReactNode;
}) {
  return (
    <StepFrame
      bar={bar}
      title={picture ? undefined : title}
      top={
        <div className="flex min-w-0 items-center gap-2.5">
          {back ? <PlaceBack {...back} /> : start}
          {school && (
            <>
              <CompanyMark
                className="size-7"
                color={school.color}
                logo={school.crestUrl}
                name={school.name}
              />
              <span className="truncate text-sm font-semibold">{school.name}</span>
            </>
          )}
        </div>
      }
    >
      {picture && (
        <div className="flex flex-col items-center gap-4 text-center">
          <LessonPicture className="size-24 lg:size-32" picture={picture} size={PICTURE_SIZE} />
          {title && <PageTitle variant="headline">{title}</PageTitle>}
        </div>
      )}
      {children}
    </StepFrame>
  );
}
