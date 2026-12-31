import { CompanyName } from "@/components/steps/company-name";
import { StepFrame } from "@/components/steps/step-page";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverLine,
  CoverShelf,
  type CoverSubject,
  CoverTitle,
} from "@zoonk/learn/_components/cover";
import { coverSquare } from "@zoonk/learn/_components/cover-size";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Skeleton } from "@zoonk/ui/components/skeleton";

type Company = React.ComponentProps<typeof CompanyName>;

const MARK = { phone: 5, wide: 8 };

function toSubject(company: Company | null, picture: LessonIcon | null): CoverSubject {
  const ground = company ? { company: company.color } : "neutral";

  return company && !picture
    ? {
        drawing: (
          <span className="flex *:size-full" style={coverSquare(MARK)}>
            <CompanyMark {...company} />
          </span>
        ),
        ground,
        kind: "drawing",
      }
    : { ground, kind: "sticker", picture };
}

function DoorFrame({ children, company }: { children: React.ReactNode; company: Company | null }) {
  return (
    <StepFrame mark={company && <CompanyName {...company} />}>
      <main className="mx-auto flex w-full max-w-240 flex-1 flex-col gap-12 pb-12 lg:justify-center">
        {children}
      </main>
    </StepFrame>
  );
}

/**
 * A way into a company, or out of it: one cover in its color with what waits inside, one line and one button. Without
 * a picture, the company's own mark stands there.
 */
export function DoorPage({
  below,
  children,
  company = null,
  field,
  inside,
  line,
  picture = null,
  title,
}: {
  /** Under it, once it's more than a door. */
  below?: React.ReactNode;
  /** The actions, the main one last. */
  children?: React.ReactNode;
  company?: Company | null;
  /** What has to be said first, between the line and the button. */
  field?: React.ReactNode;
  /** What else waits inside, as `PictureCard`s. */
  inside?: React.ReactNode;
  line?: React.ReactNode;
  picture?: LessonIcon | null;
  title: string;
}) {
  return (
    <DoorFrame company={company}>
      <CoverShelf>
        <Cover>
          <CoverArt subject={toSubject(company, picture)} />
          <CoverBody>
            <CoverTitle as="h1">{title}</CoverTitle>
            {line && <CoverLine className="wrap-anywhere">{line}</CoverLine>}
            {field && <div className="mt-4 max-w-sm">{field}</div>}
            {children && <CoverActions>{children}</CoverActions>}
          </CoverBody>
        </Cover>
        {inside && <PictureCards fill>{inside}</PictureCards>}
      </CoverShelf>
      {below}
    </DoorFrame>
  );
}

export function DoorSkeleton() {
  return (
    <DoorFrame company={null}>
      <CoverShelf aria-hidden="true">
        <Cover>
          <CoverArt subject={{ drawing: null, ground: "neutral", kind: "drawing" }} />
          <CoverBody>
            <Skeleton className="h-7 w-64 max-w-full rounded-md" />
            <Skeleton className="mt-3 h-4 w-44 max-w-full rounded-sm" />
            <Skeleton className="mt-6 h-11 w-48 max-w-full rounded-lg" />
          </CoverBody>
        </Cover>
      </CoverShelf>
    </DoorFrame>
  );
}
