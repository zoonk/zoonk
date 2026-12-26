import { useReadMonth } from "@/components/laws/law-coverage";
import { useLawPlaceName, usePlaceNames } from "@/components/laws/law-words";
import { Piece } from "@/components/pieces";
import { SitePage } from "@/components/site-page";
import { TeamBox } from "@/components/team-box";
import {
  getLawLocales,
  getLawPath,
  isForOtherStates,
  listLawsByPlace,
  listUnnamedStates,
} from "@/lib/laws";
import { getPageMetadata } from "@/lib/page-metadata";
import { readWords } from "@/lib/read-words";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { findLawCourse, getWayTaught } from "@zoonk/core/requirements/course-hours";
import { type LawCard, type Requirement } from "@zoonk/core/requirements/requirement-contract";
import { lawCards } from "@zoonk/core/requirements/requirements";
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
        "The training laws ask of companies in Brazil, the United States, Europe and the United Kingdom: who takes each, how often and what to keep, with a link to every law.",
    }),
    href: "/required",
    title: t({
      description:
        "In the site's menu and in search results: the training a law asks a company to give its people.",
      message: "Mandatory training",
    }),
  });
}

function useRowDetail(): (card: LawCard, course: Requirement | null) => string {
  const t = useExtracted();

  return (card, course) => {
    if (course) {
      return t({
        description: "Beside a course's name: how many lessons it has.",
        message: "{count, plural, one {# lesson} other {# lessons}}",
        values: { count: course.lessons.length },
      });
    }

    if (card.basis === "maybe") {
      return t({
        description:
          "Beside a training in a list of laws, when some states order it and we haven't read each one's rule.",
        message: "Not read yet",
      });
    }

    const [place = { country: "" }] = card.places;
    const taught = getWayTaught(card, { place });

    if (taught === "inPerson") {
      return t({
        description: "Beside a part of a training that a person teaches, never a screen.",
        message: "In person",
      });
    }

    return taught === "noCourse"
      ? t({
          description: "Beside a training a law asks for that Zoonk has no course on.",
          message: "No course yet",
        })
      : "";
  };
}

function useRowName(): (card: LawCard) => string {
  const t = useExtracted();
  const locale = useAppLocale();
  const placeOf = useLawPlaceName();

  return (card) => {
    const name = readWords(card.name, locale);
    const states = listUnnamedStates(card);

    if (isForOtherStates(card)) {
      return t({
        description:
          "In a list of laws, beside the ones of New York, Illinois and others: the same training in every state with no law of its own. {name} is the training, such as “Harassment at work”.",
        message: "{name}, the other states",
        values: { name },
      });
    }

    return [name, ...states.map((place) => placeOf(place))].join(", ");
  };
}

/** `course` is ours, once every lesson of it is written in the page's language. */
function LawRow({ card, course }: { card: LawCard; course: Requirement | null }) {
  const locale = useAppLocale();
  const nameOf = useRowName();
  const detailOf = useRowDetail();
  const shown = getLawLocales(card).includes(locale) ? undefined : DEFAULT_LOCALE;

  return (
    <li>
      <Link href={getLawPath(card)} locale={shown} prefetch={false}>
        <span>{nameOf(card)}</span>
        <small>{detailOf(card, course)}</small>
      </Link>
    </li>
  );
}

/** What a law orders comes before what it may, and that before what's only wise. */
function rankBasis({ basis }: LawCard): number {
  return { defense: 2, goodPractice: 2, law: 0, maybe: 1 }[basis];
}

type Ready = Awaited<ReturnType<typeof listReadyLaws>>;

function LawsByPlace({ ready }: { ready: Ready }) {
  const locale = useAppLocale();
  const t = useExtracted();
  const names = usePlaceNames();
  const monthOf = useReadMonth();

  const listRows = (laws: readonly LawCard[]) =>
    laws
      .map((card) => ({
        card,
        course: ready[card.id]?.includes(locale) ? findLawCourse(card) : null,
      }))
      .toSorted(
        (one, other) =>
          rankBasis(one.card) - rankBasis(other.card) ||
          Number(other.course !== null) - Number(one.course !== null),
      );

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-laws">
        <p className="teams-laws-reach">
          {t({
            description:
              "Over a list of trainings laws ask for, by place, about how far it goes. {month} is when we read them, such as December 2026.",
            message:
              "Not every law is here. We read these in {month}. A country, state, city or licensed trade may ask for more.",
            values: { month: monthOf(lawCards) },
          })}
        </p>
        {listLawsByPlace(locale).map(({ laws, place }) => (
          <section key={place}>
            <Headline size="small">{names[place]}</Headline>
            <ul>
              {listRows(laws).map((row) => (
                <LawRow key={row.card.id} {...row} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Field>
  );
}

async function Laws() {
  return <LawsByPlace ready={await listReadyLaws()} />;
}

export function RequiredPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/required" tone="mint">
      <SplitHero
        clip
        lead={t({
          description: "Under “What the law asks, in plain words.”, over a list of laws.",
          message:
            "Zoonk says who takes each training, how often and what to keep. Every page links to the law, so you can check.",
        })}
        scene={
          <Scene height={760} phone={470}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "What the law asks a company, and what most companies add.",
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
            "On the teams' site, over a list of the trainings laws ask for. <em> marks the part on its own line.",
          message: "What the law asks, <em>in plain words.</em>",
          values: { em },
        })}
        tone="mint"
      >
        <TeamBox
          currency={currency}
          id="need"
          placeholder={t({
            description:
              "Ends the sentence “Our team needs …”, in the box and as an example to press.",
            message: "harassment training",
          })}
        />
      </SplitHero>
      <Laws />
    </SitePage>
  );
}
