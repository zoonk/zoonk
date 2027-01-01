import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { StepFrame } from "@zoonk/ui/components/step-frame";
import { type PictureKind, getKindPicture } from "../look/kind-stickers";
import { QuestionPage } from "../look/question-page";

export type StepSchool = { color: string | null; crestUrl: string | null; name: string };

/** One question to a screen: whose school it is, the question, its answer, and one action pinned under it. */
export function StepPage({
  art,
  back,
  bar,
  children,
  line,
  picture = "school",
  wide,
  school,
  start,
  title,
}: Pick<React.ComponentProps<typeof StepFrame>, "bar" | "children" | "line" | "title"> & {
  /** In the picture's place, such as a class's circle. */
  art?: React.ReactNode;
  back?: { href: string; label: string };
  picture?: PictureKind | null;
  wide?: boolean;
  school?: StepSchool;
  /** In place of `back`, for the question before on this same page. */
  start?: React.ReactNode;
}) {
  const top = (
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
  );

  if (!title) {
    return (
      <StepFrame bar={bar} top={top}>
        {children}
      </StepFrame>
    );
  }

  return (
    <QuestionPage
      art={art}
      bar={bar}
      line={line}
      picture={picture ? getKindPicture(picture) : null}
      top={top}
      title={title}
      wide={wide}
    >
      {children}
    </QuestionPage>
  );
}
