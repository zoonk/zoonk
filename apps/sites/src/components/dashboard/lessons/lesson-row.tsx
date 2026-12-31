import { type PageLessonRow } from "@zoonk/core/brands/lesson-drafts/list-page-lessons";
import { ListRowContent, ListRowLink, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { AppWindowIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { LessonCover } from "./lesson-cover";

/** Mixed with the bar's own gray, so the legend's dot is the color people see in the bar. */
const FINISHED_CLASS = "bg-[color-mix(in_srgb,var(--success)_40%,var(--surface-3))]";

function LessonMeter({
  counts: { finished, opened, wentOn },
}: {
  counts: NonNullable<PageLessonRow["counts"]>;
}) {
  return (
    <span className="relative block h-1.5" data-slot="list-row-description">
      <Meter as="span">
        <MeterFill
          as="span"
          className={FINISHED_CLASS}
          share={opened > 0 ? finished / opened : 0}
        />
      </Meter>
      <Meter as="span" className="absolute inset-0 bg-transparent">
        <MeterFill as="span" className="bg-success" share={opened > 0 ? wentOn / opened : 0} />
      </Meter>
    </span>
  );
}

function OpenedCount({
  counts: { embedded, opened },
}: {
  counts: NonNullable<PageLessonRow["counts"]>;
}) {
  const format = useFormatter();

  return (
    <span aria-hidden="true" className="flex items-center gap-3">
      {embedded.opened > 0 && (
        <span className="flex items-center gap-1">
          <AppWindowIcon className="size-3.5" />
          {format.number(embedded.opened)}
        </span>
      )}
      <span className="text-foreground">{format.number(opened)}</span>
    </span>
  );
}

/** Each part brings the dot before it, which is cut off where the part starts a line. */
const NAME_PART_CLASS =
  "relative ps-3 before:absolute before:start-0 before:w-3 before:text-center before:text-muted-foreground before:content-['·'/'']";

export function LessonRow({
  row: { counts, cover, id, isEdited, language, series, title },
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
          <ListRowTitle className="overflow-x-clip" lang={language}>
            <span className="-ms-3 flex flex-wrap">
              {series && (
                <span className={cn(NAME_PART_CLASS, "text-muted-foreground")}>{series}</span>
              )}
              <span className={NAME_PART_CLASS}>
                {title || t({ description: "A lesson nobody named yet.", message: "No name yet" })}
              </span>
            </span>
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
              {isCounted && !isEdited && <OpenedCount counts={counts} />}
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
              {counts.embedded.opened > 0 && (
                <>
                  {", "}
                  {t({
                    description:
                      "Read by screen readers after “1,204 opened, 700 finished, 300 went to your product”: how many of those who opened the lesson did it where it plays inside the company's own website.",
                    message: "{count} of them on your website",
                    values: { count: format.number(counts.embedded.opened) },
                  })}
                </>
              )}
            </span>
          </>
        )}
      </ListRowContent>
    </ListRowLink>
  );
}

export function LessonLegend({ showsEmbedded }: { showsEmbedded: boolean }) {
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
      className: FINISHED_CLASS,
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
        {showsEmbedded && (
          <li className="flex items-center gap-2">
            <AppWindowIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
            {t({
              description:
                "In a legend of lesson numbers, beside the mark of a small browser window: opened where the lesson plays inside the company's own website.",
              message: "On your website",
            })}
          </li>
        )}
      </ul>
      <span className="text-muted-foreground">{t("Last 30 days")}</span>
    </div>
  );
}
