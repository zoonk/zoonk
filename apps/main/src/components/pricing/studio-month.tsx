import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";

/** One mark is two lessons, so the free month's lessons fill whole marks. */
const LESSONS_A_MARK = 2;
const GROUPS_IN_MONTH = 4;
const MARKS_IN_GROUP = 5;
const GROUPS = Array.from({ length: GROUPS_IN_MONTH }, (_, group) => group);
const MARKS = Array.from({ length: MARKS_IN_GROUP }, (_, mark) => mark);
const MARKS_TOTAL = GROUPS.length * MARKS.length;

/** `endless` fades the row's end, so a row with no limit reads as running on, not as a count. */
function MonthRow({
  amount,
  endless = false,
  marks,
  name,
}: {
  amount: string;
  endless?: boolean;
  marks: number;
  name: string;
}) {
  return (
    <>
      <b>{name}</b>
      <span aria-hidden="true" className="st-month" data-endless={endless || undefined}>
        {GROUPS.map((group) => (
          <span key={group}>
            {MARKS.map((mark) => (
              <i data-on={group * MARKS.length + mark < marks || undefined} key={mark} />
            ))}
          </span>
        ))}
      </span>
      <span className="st-month-amount">{amount}</span>
    </>
  );
}

/** The one difference that matters between the plans: a month of lessons, Free against Plus. */
export async function StudioMonth() {
  const t = await getExtracted();
  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;

  return (
    <section
      aria-labelledby="study-more"
      className="st-sec st-chapter st-month-chapter st-wrap st-grid"
    >
      <div className="st-txt">
        <h2 className="st-h2 st-trim" id="study-more">
          {t("Study as much as you want.")}
        </h2>
        <p className="st-lead st-trim">
          {t(
            "A free account has {count, plural, one {# lesson} other {# lessons}} a month. Plus has no monthly limit, so you can keep going whenever you want to study more.",
            { count: lessons },
          )}
        </p>
      </div>

      <div className="st-scene">
        <div className="st-plate st-month-plate">
          <p className="st-month-title">{t("A month of study")}</p>
          <p className="st-month-note">
            {t({
              description:
                "Under a picture of a month of study, where each small bar stands for a few lessons: how many.",
              message: "Each mark is {count, plural, one {# lesson} other {# lessons}}",
              values: { count: LESSONS_A_MARK },
            })}
          </p>
          <div className="st-month-rows">
            <MonthRow
              amount={t({
                description:
                  "At the end of the free plan's row in a picture of a month of study: its lessons.",
                message: "{count, plural, one {# lesson} other {# lessons}}",
                values: { count: lessons },
              })}
              marks={Math.ceil(lessons / LESSONS_A_MARK)}
              name={t("Free")}
            />
            <MonthRow
              amount={t({
                description:
                  "At the end of Plus's row in a picture of a month of study: lessons have no monthly limit.",
                message: "No limit",
              })}
              endless
              marks={MARKS_TOTAL}
              name={t("Plus")}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
