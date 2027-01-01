import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { LawFour, type SeenLaw } from "./law-four";
import { useLawLine } from "./law-head";
import { type WayTaught } from "./no-course";

/** A law no course of ours teaches, whole in one cover with the press that keeps who was taught. */
export function LawCover({
  action,
  children,
  first,
  picture,
  taught,
  title,
  ...law
}: Omit<SeenLaw, "course"> & {
  /** Left out where the law isn't the company's. */
  action?: React.ReactNode;
  /** What a person has to settle about it. */
  children?: React.ReactNode;
  /** What comes before the law itself: which one is theirs. */
  first?: React.ReactNode;
  picture: LessonIcon | null;
  taught: WayTaught;
  title: string;
}) {
  const { card, rules } = law;

  return (
    <div className={SIDE_COLUMN_CLASS}>
      <div className="flex min-w-0 flex-col gap-4">
        {first}
        <CoverShelf>
          <CoverFrame
            as="h1"
            line={useLawLine({ card, rules, taught, title })}
            subject={{ ground: "neutral", kind: "sticker", picture }}
            title={title}
          >
            {action}
          </CoverFrame>
        </CoverShelf>
        {children}
      </div>
      <LawFour course={null} {...law} />
    </div>
  );
}
