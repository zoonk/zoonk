import { LawQuestions, useFirstView } from "@/components/laws/law-by-place";
import { useLawFacts } from "@/components/laws/law-facts";
import { SitePage } from "@/components/site-page";
import {
  findCommonText,
  getLawCurrency,
  getLawLocales,
  getLawPath,
  readLawTitle,
} from "@/lib/laws";
import { getPageMetadata } from "@/lib/page-metadata";
import { readWords } from "@/lib/read-words";
import { getStartHref } from "@/lib/start-path";
import { findLawCourse, getWayTaught } from "@zoonk/core/requirements/course-hours";
import { getLawPicture } from "@zoonk/core/requirements/law-pictures";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import { type LawRules } from "@zoonk/core/requirements/rules";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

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
        "What the law asks, in plain words. We don’t have a course on it yet, and Zoonk keeps who took one elsewhere and when to do it again.",
    });
  }

  if (hasLessons(card) && !findLawCourse(card)) {
    return t({
      description:
        "Under the name of a law whose training is longer than any course of ours. It says what the page and our product do.",
      message:
        "What the law asks, in plain words. Zoonk keeps who took the training and when to do it again.",
    });
  }

  if (!hasLessons(card)) {
    return t({
      description:
        "Under the name of a law whose training only a person can teach. It says what the page and our product do.",
      message:
        "What the law asks, in plain words. A person has to teach it, and Zoonk keeps who took it and when to do it again.",
    });
  }

  if (!isReady) {
    return card.basis === "law"
      ? t({
          description: "Under the name of a law on training, while our course on it isn't written.",
          message: "What the law asks, in plain words, with a link to the official text.",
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
          "What the law asks, in plain words, and a Zoonk course ready to give to your team.",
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

const PICTURE_SIZE = 256;

/** Its picture, large, over what it says in four short lines, as the product shows it. */
function LawFour({ card }: { card: LawCard }) {
  const { name: place, rules } = useFirstView(card);
  return rules && <FourFacts card={card} place={place} rules={rules} />;
}

function FourFacts({
  card,
  place,
  rules,
}: {
  card: LawCard;
  /** Said where another place has facts of its own. */
  place?: string;
  rules: LawRules;
}) {
  const facts = useLawFacts({ card, rules });

  return (
    <aside className="st-card teams-law-four">
      <LessonPicture picture={getSticker(getLawPicture(card))} size={PICTURE_SIZE} />
      {place && <p>{place}</p>}
      <dl>
        {facts.map(
          ({ icon: Icon, name, text }) =>
            text && (
              <div key={name}>
                <dt>
                  <Icon aria-hidden="true" />
                  <span className="sr-only">{name}</span>
                </dt>
                <dd>{text}</dd>
              </div>
            ),
        )}
      </dl>
    </aside>
  );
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
        lead={useLead(card, isReady)}
        scene={<LawFour card={card} />}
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
            <a className={cn("st-button", isReady && "teams-outline")} href={text.url}>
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
