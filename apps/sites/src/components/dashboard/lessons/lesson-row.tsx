import { type PageLessonRow } from "@zoonk/core/brands/lesson-drafts/list-page-lessons";
import { ListRowContent, ListRowLink, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted, useFormatter } from "next-intl";
import { LessonCover } from "./lesson-cover";

/** How far people got: the ones who went to the product, over the ones who finished, over all. */
function LessonMeter({
  counts: { finished, opened, wentOn },
}: {
  counts: NonNullable<PageLessonRow["counts"]>;
}) {
  return (
    <span className="relative block h-1.5" data-slot="list-row-description">
      <Meter as="span">
        <MeterFill as="span" className="bg-success/40" share={opened > 0 ? finished / opened : 0} />
      </Meter>
      <Meter as="span" className="absolute inset-0 bg-transparent">
        <MeterFill as="span" className="bg-success" share={opened > 0 ? wentOn / opened : 0} />
      </Meter>
    </span>
  );
}

/** A lesson with its picture and how far people get in it, or that nobody sees it yet. */
export function LessonRow({
  row: { counts, cover, id, isEdited, language, title },
}: {
  row: PageLessonRow;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const isCounted = counts !== null && counts.opened > 0;

  return (
    <ListRowLink href={`/dashboard/lessons/${id}`}>
      <LessonCover cover={cover} />
      <ListRowContent className="gap-2">
        <span className="flex items-start justify-between gap-3">
          <ListRowTitle lang={language}>
            {title || t({ description: "A lesson nobody named yet.", message: "No name yet" })}
          </ListRowTitle>
          <span className="text-muted-foreground flex h-lh shrink-0 items-center text-sm">
            <span className="font-mono text-xs tabular-nums">
              {isEdited &&
                t({
                  description: "Beside a lesson with changes that aren't live.",
                  message: "Changed",
                })}
              {!counts &&
                t({ description: "Beside a lesson that isn't on the page yet.", message: "Draft" })}
              {isCounted && !isEdited && (
                <span aria-hidden="true">{format.number(counts.opened)}</span>
              )}
            </span>
          </span>
        </span>
        {isCounted && (
          <>
            <LessonMeter counts={counts} />
            <span className="sr-only">
              {t("{opened} opened, {finished} finished, {wentOn} went to your product", {
                finished: format.number(counts.finished),
                opened: format.number(counts.opened),
                wentOn: format.number(counts.wentOn),
              })}
            </span>
          </>
        )}
      </ListRowContent>
    </ListRowLink>
  );
}

/** What the parts of every bar are, where any lesson has one. The number over it counts all of it. */
export function LessonLegend() {
  const t = useExtracted();

  const parts = [
    {
      className: "bg-success",
      name: t({
        description:
          "In a legend of what people did with a lesson, beside “Finished it” and “Opened it”: they went on to the company's product. “They” is the people, so the three are verbs in the plural.",
        message: "Went to your product",
      }),
    },
    {
      className: "bg-success/40",
      name: t({
        description:
          "In a legend of what people did with a lesson, beside “Went to your product” and “Opened it”. “They” is the people, so the three are verbs in the plural.",
        message: "Finished it",
      }),
    },
    {
      className: "bg-surface-3",
      name: t({
        description:
          "In a legend of what people did with a lesson, beside “Went to your product” and “Finished it”. “They” is the people, so the three are verbs in the plural.",
        message: "Opened it",
      }),
    },
  ];

  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 text-sm">
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        {parts.map(({ className, name }) => (
          <li className="flex items-center gap-2" key={name}>
            <span aria-hidden="true" className={`size-2 rounded-full ${className}`} />
            {name}
          </li>
        ))}
      </ul>
      <span className="text-muted-foreground">{t("Last 30 days")}</span>
    </div>
  );
}
