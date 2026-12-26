import { LawQuestions } from "@/components/laws/law-by-place";
import { Piece } from "@/components/pieces";
import { SitePage } from "@/components/site-page";
import {
  type LawPlace,
  findCommonText,
  getLawCurrency,
  getLawLocales,
  getLawPath,
  getLawPlace,
  readLawTitle,
} from "@/lib/laws";
import { getPageMetadata } from "@/lib/page-metadata";
import { type PieceName } from "@/lib/pieces";
import { readWords } from "@/lib/read-words";
import { getStartHref } from "@/lib/start-path";
import { findLawCourse, getWayTaught } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

const PLACE_PIECES: Record<LawPlace, PieceName> = {
  BR: "requiredBrazil",
  DE: "requiredEurope",
  ES: "requiredEurope",
  EU: "requiredEurope",
  FR: "requiredEurope",
  GB: "requiredKingdom",
  PT: "requiredEurope",
  US: "requiredStates",
};

const YEAR = 12;

export async function getLawMetadata(card: LawCard): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const { law, name } = readLawTitle(card, locale);

  const description = law
    ? t({
        description:
          "A law's page in search results. {name} is a training, such as “Harassment at work”, and {law} a law or an official guide, such as “Lei 14.457”.",
        message:
          "{name}: who has to take it, how often, for how long and what to keep, from {law}. With a link to the official text.",
        values: { law, name },
      })
    : t({
        description:
          "In search results, the page of a training that each of several places has a law of its own on. {name} is the training, such as “Human trafficking, for hotels”.",
        message:
          "{name}: who has to take it, how often, for how long and what to keep, place by place. With links to the official texts.",
        values: { name },
      });

  return getPageMetadata({
    description,
    href: getLawPath(card),
    locales: getLawLocales(card),
    title: law
      ? t({
          description:
            "A law's page title in search results. {name} is a training, such as “Harassment at work”, and {law} a law or an official guide, such as “Lei 14.457”.",
          message: "{name} training, {law}",
          values: { law, name },
        })
      : t({
          description:
            "In search results, the page of a training that each of several places has a law of its own on. {name} is the training, such as “Human trafficking, for hotels”.",
          message: "{name}: what each law asks",
          values: { name },
        }),
  });
}

function useLead(card: LawCard, isReady: boolean): string {
  const t = useExtracted();
  const [place = { country: "" }] = card.places;

  if (card.basis === "maybe") {
    return t({
      description:
        "Under the name of a training some places order by law, when we don't know which ones do.",
      message:
        "Some places order it by law, and we don’t know if yours does. Here’s what we read, and where to ask.",
    });
  }

  if (getWayTaught(card, { place }) === "noCourse") {
    return t({
      description:
        "Under the name of a law on training that Zoonk has no course on. It says what the page and our product do.",
      message:
        "What the law asks of your company, in plain words. We don’t have a course on it yet, and Zoonk keeps who took one elsewhere and when to do it again.",
    });
  }

  if (hasLessons(card) && !findLawCourse(card)) {
    return t({
      description:
        "Under the name of a law whose training is longer than any course of ours. It says what the page and our product do.",
      message:
        "What the law asks of your company, in plain words. Zoonk keeps who took the training and when to do it again.",
    });
  }

  if (!hasLessons(card)) {
    return t({
      description:
        "Under the name of a law whose training only a person can teach. It says what the page and our product do.",
      message:
        "What the law asks of your company, in plain words. A person has to teach it, and Zoonk keeps who took it and when to do it again.",
    });
  }

  if (!isReady) {
    return card.basis === "law"
      ? t({
          description: "Under the name of a law on training, while our course on it isn't written.",
          message:
            "Zoonk says what the law asks of your company in plain words, with a link to the official text.",
        })
      : t({
          description:
            "Under the name of a training that official guides speak of and no law orders for every company, while our course on it isn't written.",
          message:
            "No law orders it for every company. Zoonk says what the official texts do, in plain words.",
        });
  }

  return card.basis === "law"
    ? t({
        description: "Under the name of a law on training.",
        message:
          "What the law asks of your company, in plain words, and a Zoonk course ready to give to your team.",
      })
    : t({
        description:
          "Under the name of a training that official guides speak of and no law orders for every company.",
        message:
          "No law orders it for every company. Here’s what the official texts say, in plain words, and a Zoonk course ready to give to your team.",
      });
}

/** Longer than this, it's a guide's or an agency's title, and nobody searches for it. */
const LONGEST_LAW_NAME = 24;

function LawTitle({ card }: { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { law, name } = readLawTitle(card, locale);
  const values = { em, law, name };

  const months = card.groups.flatMap(({ again, isEveryone }) =>
    isEveryone ? again.map((clause) => (clause.kind === "says" ? clause.months : null)) : [null],
  );

  if (card.basis === "maybe") {
    return t.rich({
      description:
        "Over a page about a training some places order by law, when we don't know which ones do: “Serving alcohol: does the law ask?”. <em> marks the part on its own line.",
      message: "{name}: <em>does the law ask?</em>",
      values,
    });
  }

  if (card.basis !== "law") {
    return t.rich({
      description:
        "Over a page about a training that official guides speak of and no law orders for every company: “AI at work: what the guides say”. <em> marks the part on its own line.",
      message: "{name}: <em>what the guides say</em>",
      values,
    });
  }

  if (!law || law.length > LONGEST_LAW_NAME) {
    return t.rich({
      description:
        "Over a page about a training a law asks for: “First aid: what the law asks”. <em> marks the part on its own line.",
      message: "{name}: <em>what the law asks</em>",
      values,
    });
  }

  return months.every((every) => every === YEAR)
    ? t.rich({
        description:
          "A law's name over the training it asks for: “Lei 14.457 Harassment at work, every year”. <em> marks the part on its own line.",
        message: "{law} <em>{name}, every year</em>",
        values,
      })
    : t.rich({
        description:
          "[joined-parts] A law's name over the training it asks for: “NR-6 Protective equipment”. <em> marks the part on its own line.",
        message: "{law} <em>{name}</em>",
        values,
      });
}

export function LawPage({ card, isReady }: { card: LawCard; isReady: boolean }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const text = findCommonText(card);

  return (
    <SitePage
      currency={getLawCurrency(card)}
      locales={getLawLocales(card)}
      path={getLawPath(card)}
      tone="mint"
    >
      <SplitHero
        clip
        lead={useLead(card, isReady)}
        scene={
          <Scene height={760} phone={470}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "The training a company has to give, and how many people took each.",
              })}
              at={[150, 50, 380, 4]}
              eager
              name={PLACE_PIECES[getLawPlace(card)]}
              phone={[70, 20, 250, 4]}
            />
          </Scene>
        }
        title={<LawTitle card={card} />}
        tone="mint"
      >
        <div className="teams-law-actions">
          {isReady && (
            <a
              className="st-button"
              href={getStartHref({ locale, need: readWords(card.name, locale) })}
            >
              {t({
                description: "Opens the course on this law, before any account.",
                message: "See the course",
              })}
            </a>
          )}
          {text && (
            <a className="st-button teams-outline" href={text.url}>
              {card.basis === "law"
                ? t({
                    description: "Opens a law's official text, on the government's site.",
                    message: "Read the law",
                  })
                : t({
                    description: "Opens an official text that isn't a law, on its author's site.",
                    message: "Read the official text",
                  })}
            </a>
          )}
        </div>
      </SplitHero>
      <LawQuestions card={card} course={isReady ? findLawCourse(card) : null} />
    </SitePage>
  );
}
