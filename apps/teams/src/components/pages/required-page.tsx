import { usePlaceNames } from "@/components/laws/law-words";
import { Piece } from "@/components/pieces";
import { SitePage } from "@/components/site-page";
import {
  getLawLocales,
  getLawPath,
  isForOtherStates,
  listLawsByPlace,
  readWords,
} from "@/lib/laws";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import { listReadyLaws } from "@zoonk/core/teams/required/list-ready-laws";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getRequiredMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page that lists the laws on training at work, in search results.",
      message:
        "The training laws ask of companies in Brazil, the United States, Europe and the United Kingdom: who takes each, how often and what to keep, with a course already written for most of them.",
    }),
    href: "/required",
    title: t({
      description:
        "In the site's menu and in search results: the training a law asks a company to give its people.",
      message: "Mandatory training",
    }),
  });
}

function LawRow({ card, isReady }: { card: LawCard; isReady: boolean }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const name = readWords(card.name, locale);
  const course = findLawCourse(card);
  const shown = getLawLocales(card).includes(locale) ? undefined : DEFAULT_LOCALE;

  return (
    <li>
      <Link href={getLawPath(card)} locale={shown} prefetch={false}>
        <span>
          {isForOtherStates(card)
            ? t({
                description:
                  "In a list of laws, beside the ones of New York, Illinois and others: the same training in every state with no law of its own. {name} is the training, such as “Harassment at work”.",
                message: "{name}, the other states",
                values: { name },
              })
            : name}
        </span>
        <small>
          {course &&
            isReady &&
            t({
              description: "Beside a course's name: how many lessons it has.",
              message: "{count, plural, one {# lesson} other {# lessons}}",
              values: { count: course.lessons.length },
            })}
          {!hasLessons(card) &&
            t({
              description: "Beside a part of a training that a person teaches, never a screen.",
              message: "In person",
            })}
        </small>
      </Link>
    </li>
  );
}

type Ready = Awaited<ReturnType<typeof listReadyLaws>>;

function LawsByPlace({ ready }: { ready: Ready }) {
  const locale = useAppLocale();
  const names = usePlaceNames();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-laws">
        {listLawsByPlace(locale).map(({ laws, place }) => (
          <section key={place}>
            <Headline size="small">{names[place]}</Headline>
            <ul>
              {laws.map((card) => (
                <LawRow
                  card={card}
                  isReady={ready[card.id]?.includes(locale) ?? false}
                  key={card.id}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Field>
  );
}

/** A law's row counts its lessons once they're all written, in the page's language. */
async function Laws() {
  return <LawsByPlace ready={await listReadyLaws()} />;
}

/** Every law we have a card for, by the place it applies in. */
export function RequiredPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/required" tone="mint">
      <SplitHero
        clip
        lead={t({
          description: "Under “What the law asks, already written.”, over a list of laws.",
          message:
            "Who takes each training, how often and what to keep. Most have a course ready to give, and every page links to the law, so you can check.",
        })}
        scene={
          <Scene height={760} phone={470}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "Mandatory courses, ready to give.",
              })}
              at={[150, 50, 380, 4]}
              eager
              name="library"
              phone={[70, 20, 250, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "On the teams' site: the training a law asks a company for already exists. <em> marks the part on its own line.",
          message: "What the law asks, <em>already written.</em>",
          values: { em },
        })}
        tone="mint"
      >
        {null}
      </SplitHero>
      <Laws />
    </SitePage>
  );
}
