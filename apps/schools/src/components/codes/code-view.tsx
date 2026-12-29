import { OfficialCredit, OfficialText } from "@/components/library/official-text";
import { ReadyList } from "@/components/library/ready-list";
import { WrittenWith } from "@/components/library/written-with";
import { ActivityWords } from "@/components/plan/activity-words";
import { CheckQuestions } from "@/components/plan/check-questions";
import { StudentPages } from "@/components/plan/sheet-pages";
import { getCodePath } from "@/lib/alternates";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { type PublicCode, type PublicCodePage } from "@zoonk/core/schools/library/public-codes";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { PrintArea } from "@zoonk/print/print-area";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { useExtracted } from "next-intl";
import { AnswersRow } from "./answers-row";
import { PrintButton } from "./print-button";

/** Whose paper it is, before a school has put its own name on it. */
const NOBODYS_SCHOOL = { crestUrl: null, name: "Zoonk" };

function CodeHero({ page }: { page: PublicCodePage }) {
  const t = useExtracted();
  const { item, lessons, plan } = page;

  return (
    <SplitHero
      scene={
        <div className="pt-6 pb-24 lg:py-0 lg:ps-10">
          <div className="st-card bg-background text-foreground flex flex-col gap-8 rounded-3xl p-6 sm:p-9">
            <OfficialText item={item} />
            <ReadyList
              board={null}
              isOnPage
              item={item}
              lessons={lessons}
              moreLessons={false}
              plan={plan}
              track={null}
            />
          </div>
        </div>
      }
      title={
        item.code ? (
          <>
            {item.code} {em(item.title)}
          </>
        ) : (
          item.title
        )
      }
      size="section"
      tone="sky"
    >
      <div className="st-start flex flex-wrap gap-3">
        <Link className="st-button" href={NEW_SCHOOL_PATH}>
          {t({
            description: "Starts a school, from the public page of a curriculum code.",
            message: "Use it with your class",
          })}
        </Link>
        <PrintButton className="st-button st-button-ghost">
          {t({ description: "Prints this page.", message: "Print" })}
        </PrintButton>
      </div>
    </SplitHero>
  );
}

function Next({ next }: Pick<PublicCodePage, "next">) {
  const t = useExtracted();

  return (
    <section aria-labelledby="next" className="st-faq">
      <Headline id="next" size="small">
        {t({
          description: "The curriculum's next topics, on a topic's page.",
          message: "After this one",
        })}
      </Headline>
      <ul className="divided-rows flex flex-col">
        {next.map(({ code, path, title }) => (
          <li key={path.code}>
            <Link
              className="group focus-visible:ring-ring/50 flex flex-col gap-1 rounded-md py-5 outline-none focus-visible:ring-[3px]"
              href={getCodePath(path)}
            >
              {code && <b className="text-lg font-semibold">{code}</b>}
              <span className="text-muted-foreground group-hover:text-foreground">{title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What anyone reads of an official topic: the class somebody wrote for it, with its answers kept for teachers. */
export function CodeView({ page, place }: { page: PublicCodePage } & Pick<PublicCode, "place">) {
  const t = useExtracted();
  const { item, next, plan } = page;
  const { activity } = plan.content.plan;

  return (
    <>
      <CodeHero page={page} />
      <Field id="activity" tone="paper">
        <div className="st-wrap st-room flex flex-col gap-8">
          <Headline size="small">{activity.title}</Headline>
          <ActivityWords activity={activity} />
        </div>
      </Field>
      <Field id="sheet" tone="peach">
        <div className="st-wrap st-room flex flex-col gap-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <Headline size="small">{t("Worksheet")}</Headline>
            <PrintButton className="st-button">
              {t({ description: "Prints this page.", message: "Print" })}
            </PrintButton>
          </div>
          <PrintArea onScreen="paper">
            <StudentPages
              content={plan.content}
              details={[item.code ?? item.title]}
              language={plan.language}
              place={place ?? ""}
              school={NOBODYS_SCHOOL}
            />
          </PrintArea>
        </div>
      </Field>
      <Field id="check" tone="paper">
        <div className="st-wrap st-room flex flex-col gap-20">
          <section className="flex flex-col gap-8">
            <Headline size="small">{t("Quick check")}</Headline>
            <CheckQuestions check={plan.content.check} icons={plan.content.icons} />
            <AnswersRow itemId={item.id} />
          </section>
          {next.length > 0 && <Next next={next} />}
          <div className="flex flex-col gap-3">
            <WrittenWith sources={plan.content.sources} />
            <OfficialCredit item={item} />
          </div>
        </div>
      </Field>
    </>
  );
}
