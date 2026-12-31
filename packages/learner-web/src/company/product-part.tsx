import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { useExtracted } from "next-intl";
import { LessonRow } from "./lesson-row";
import { TitleRows } from "./title-rows";

const HOW_TOS_WITH_HEADING = 3;

export const PART_TITLE_CLASS = "text-section lg:text-2xl lg:leading-8";

/** What one product's lessons are: why it's worth having, then each thing people do with it. */
export function ProductPart({
  home,
  isFirst,
  lessons,
  name,
}: {
  home: string;
  isFirst: boolean;
  lessons: readonly CompanyCourse[];
  name: string | null;
}) {
  const t = useExtracted();
  const howTo = lessons.filter(({ kind }) => kind === "howTo");
  const isAllHowTo = name !== null && howTo.length === lessons.length;
  const isOneList = isAllHowTo || (!isFirst && howTo.length < HOW_TOS_WITH_HEADING);
  const whys = isOneList ? lessons : lessons.filter(({ kind }) => kind === "why");
  const howTos = isOneList ? [] : howTo;
  const HowToTitle = name ? "h3" : "h2";
  const row = (course: CompanyCourse) => <LessonRow course={course} home={home} />;

  return (
    <section aria-label={name ?? undefined} className="flex flex-col gap-10 lg:gap-12">
      {whys.length > 0 && (
        <div className="flex flex-col gap-5 lg:gap-6">
          {name && <h2 className={PART_TITLE_CLASS}>{name}</h2>}
          <TitleRows items={whys}>{row}</TitleRows>
        </div>
      )}
      {howTos.length > 0 && (
        <div className="flex flex-col gap-5 lg:gap-6">
          <HowToTitle className={name ? "text-section" : PART_TITLE_CLASS}>
            {t({
              description:
                "Over the lessons on a company's page that each teach one task with its product. It stands alone as a heading, over whole titles such as “Send an invoice”, so in Portuguese it’s “Como fazer”, never “Como”.",
              message: "How to",
            })}
          </HowToTitle>
          <TitleRows items={howTos}>{row}</TitleRows>
        </div>
      )}
    </section>
  );
}
