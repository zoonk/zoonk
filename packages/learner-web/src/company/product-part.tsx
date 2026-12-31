"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CardGrid } from "./card-grid";
import { BesideLessonCard, LeadLessonCard, LessonCard } from "./lesson-card";

/** On a computer, as many as the lead's height holds. */
const MOST_BESIDE = 3;

/** The first lesson large, the next few beside it on a computer, then the rest in full rows. */
function LeadingLessons({ home, lessons }: { home: string; lessons: readonly CompanyCourse[] }) {
  const [lead, ...others] = lessons;
  const beside = others.slice(0, MOST_BESIDE);

  if (!lead) {
    return null;
  }

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      <div className="lead-lessons grid gap-8">
        <LeadLessonCard course={lead} home={home} isAlone={beside.length === 0} isMain />
        {beside.length > 0 && (
          <ul className="grid content-start gap-5 sm:grid-cols-2 sm:gap-6">
            {beside.map((course) => (
              <li key={course.id}>
                <BesideLessonCard count={beside.length} course={course} home={home} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <LessonGrid home={home} lessons={others.slice(MOST_BESIDE)} />
    </div>
  );
}

function LessonGrid({ home, lessons }: { home: string; lessons: readonly CompanyCourse[] }) {
  return (
    lessons.length > 0 && (
      <CardGrid cards={lessons}>
        {(course, inRow) => <LessonCard course={course} home={home} inRow={inRow} />}
      </CardGrid>
    )
  );
}

/** Fewer than this read as one list, whichever kind each is. */
const HOW_TOS_WITH_HEADING = 3;

/** One product's lessons: why it's worth it, then how to use it. The page's first is large. */
export function ProductPart({
  home,
  isFirst,
  lessons,
  name,
}: {
  home: string;
  isFirst: boolean;
  lessons: readonly CompanyCourse[];
  /** Over its lessons, when the page has another product's too. */
  name: string | null;
}) {
  const t = useExtracted();
  const howTo = lessons.filter(({ kind }) => kind === "howTo");
  const isOneList = !isFirst && howTo.length < HOW_TOS_WITH_HEADING;
  const whys = isOneList ? lessons : lessons.filter(({ kind }) => kind === "why");
  const howTos = isOneList ? [] : howTo;
  const Title = name ? "h3" : "h2";
  const Whys = isFirst ? LeadingLessons : LessonGrid;
  const HowTos = isFirst && whys.length === 0 ? LeadingLessons : LessonGrid;

  return (
    <section
      aria-label={name ?? undefined}
      className={cn("flex flex-col", whys.length > 0 ? "gap-8 lg:gap-12" : "gap-4 lg:gap-5")}
    >
      <div className="flex flex-col gap-4 empty:hidden lg:gap-5">
        {name && <h2 className="text-section lg:text-2xl lg:leading-8">{name}</h2>}
        <Whys home={home} lessons={whys} />
      </div>
      {howTos.length > 0 && (
        <div className="flex flex-col gap-4 lg:gap-5">
          <Title className="text-section">
            {t({
              description:
                "Over the lessons on a company's page that each teach one task with its product. It stands alone as a heading, over whole titles such as “Send an invoice”, so in Portuguese it’s “Como fazer”, never “Como”.",
              message: "How to",
            })}
          </Title>
          <HowTos home={home} lessons={howTos} />
        </div>
      )}
    </section>
  );
}
