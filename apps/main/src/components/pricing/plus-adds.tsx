import { ProductWindow } from "@/components/public/product-window";
import { Stop, StopBody, StopHeader, StopTitle } from "@/components/public/stop";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

const PLUS_ADDS_TITLE_ID = "plus-adds";

/** One mark is three lessons, as many as a plan gives at a time. */
const LESSONS_A_MARK = 3;

const GROUPS_IN_PICTURE = 4;
const MARKS_IN_GROUP = 5;

const GROUPS = Array.from({ length: GROUPS_IN_PICTURE }, (_, group) => group);
const MARKS = Array.from({ length: MARKS_IN_GROUP }, (_, mark) => mark);

const MARKS_TOTAL = GROUPS.length * MARKS.length;

/** Each row spans the month's grid, so every label shares the widest one's column. */
const MONTH_ROW_CLASS = "col-span-2 grid grid-cols-subgrid items-center";

function MonthRow({ marks, name }: { marks: number; name: string }) {
  return (
    <div className={MONTH_ROW_CLASS}>
      <p className="text-sm font-semibold">{name}</p>

      <div aria-hidden="true" className="grid grid-cols-4 gap-2">
        {GROUPS.map((group) => (
          <MeterParts className="h-2.5" key={group}>
            {MARKS.map((mark) => (
              <MeterPart
                className={cn(group * MARKS.length + mark < marks && "bg-success")}
                key={mark}
              />
            ))}
          </MeterParts>
        ))}
      </div>
    </div>
  );
}

export async function PlusAdds() {
  const t = await getExtracted();
  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;

  return (
    <Stop aria-labelledby={PLUS_ADDS_TITLE_ID} band>
      <StopHeader>
        <Eyebrow>
          {t({
            description: "Small label over a section that shows what a subscription adds.",
            message: "What Plus adds",
          })}
        </Eyebrow>

        <StopTitle id={PLUS_ADDS_TITLE_ID}>
          {t(
            "A free account has {count, plural, one {# lesson} other {# lessons}} a month. Plus has no monthly limit.",
            { count: lessons },
          )}
        </StopTitle>
      </StopHeader>

      <StopBody>
        <ProductWindow className="flex flex-col gap-5 p-6 sm:p-7">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-semibold">{t("A month of study")}</p>
            <p className="text-muted-foreground text-compact">
              {t({
                description: "Under a picture of a month of study: the example it draws.",
                message: "Example · {count, plural, one {# short lesson} other {# short lessons}}",
                values: { count: MARKS_TOTAL * LESSONS_A_MARK },
              })}
            </p>
          </div>

          <div className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-5">
            <MonthRow marks={Math.ceil(lessons / LESSONS_A_MARK)} name={t("Free")} />
            <MonthRow marks={MARKS_TOTAL} name={t("Plus")} />
          </div>
        </ProductWindow>
      </StopBody>
    </Stop>
  );
}
