import { QuestionList } from "@/components/questions";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { type LawView, listLawViews } from "@zoonk/core/requirements/law-views";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { listLawTexts } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { LawPlace, LawPlacePicks, LawPlaces } from "./law-places";
import { type OfLaw, useLawQuestions } from "./law-questions";
import { useLawPlaceName } from "./law-words";

function LawTexts({ card, texts }: { card: LawCard; texts: readonly string[] }) {
  const t = useExtracted();
  const shown = listLawTexts(card).filter(({ id }) => texts.includes(id));

  return (
    <details className="teams-law-texts">
      <summary>
        {t({
          description:
            "Row that opens the official pages, on government sites, that a law's card is from.",
          message: "{count, plural, one {# official page} other {# official pages}}",
          values: { count: shown.length },
        })}
      </summary>
      {shown.map(({ id, title, url }) => (
        <a href={url} key={id}>
          {title}
        </a>
      ))}
    </details>
  );
}

function LawSources({ card }: { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const isoDate = card.texts[0]?.readOn ?? "";

  const words = {
    date: formatIsoDate({ isoDate, locale, role: "sentence", today: isoDate, year: "always" }),
  };

  return (
    <p className="st-note st-faq-help">
      {card.basis === "law"
        ? t({
            description:
              "Beside what a law asks of companies. {date} is a day, such as December 23, 2026.",
            message: "We read the law on {date} and show what it asks. This isn’t legal advice.",
            values: words,
          })
        : t({
            description:
              "Beside what official guides say to companies, where no law orders a training. {date} is a day, such as December 23, 2026.",
            message:
              "We read the official texts on {date} and show what they say. This isn’t legal advice.",
            values: words,
          })}
    </p>
  );
}

function PlaceQuestions(props: OfLaw & { isFirst: boolean }) {
  const { isFirst, ...ofLaw } = props;
  const items = useLawQuestions(ofLaw);

  return (
    <>
      {isFirst && <JsonLd items={[faqJsonLd(items)]} />}
      <div className="st-qs">
        <QuestionList items={items} />
      </div>
    </>
  );
}

const REST = "rest";

function useViews(card: LawCard): (LawView & { id: string; name: string })[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const views = listLawViews(card);

  const named = views
    .filter(({ places }) => places.length > 0)
    .map((view) => ({
      ...view,
      id: view.places.map(({ country, region }) => region ?? country).join("-"),
      name: view.places.map((place) => nameOf(place)).join(", "),
    }))
    .toSorted((one, other) => one.name.localeCompare(other.name, locale));

  const rest = views
    .filter(({ places }) => places.length === 0)
    .map((view) => ({
      ...view,
      id: REST,
      name: t({
        description:
          "Last of the places to pick on a page about a law, after such as “Germany” and “France”: the law is seen for any other.",
        message: "Somewhere else",
      }),
    }));

  return [...named, ...rest];
}

/** Where most readers of the page's language are, then what holds wherever the card names no place. */
function findFirst(views: ReturnType<typeof useViews>, locale: string) {
  const [first] = views;

  const theirs = views.find(({ places }) =>
    places.some(({ country }) => country.toLowerCase() === locale),
  );

  return theirs ?? views.find(({ places }) => places.length === 0) ?? first;
}

/** What the page opens on, with its place where it's one of several. What holds anywhere else names none. */
export function useFirstView(card: LawCard) {
  const locale = useAppLocale();
  const views = useViews(card);
  const first = findFirst(views, locale);
  const isNamed = views.length > 1 && first?.id !== REST;
  return { name: isNamed ? first?.name : undefined, rules: first?.rules };
}

const TITLE_ID = "questions-title";

export function LawQuestions({ card }: Pick<OfLaw, "card">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const views = useViews(card);
  const first = findFirst(views, locale)?.id ?? "";

  return (
    <LawPlaces first={first}>
      <Field aria-labelledby={TITLE_ID} tone="paper">
        <div className="st-wrap st-room st-faq">
          <div>
            <Headline id={TITLE_ID} size="small">
              {card.basis === "law" || card.basis === "maybe"
                ? t({
                    description: "Over the questions about one law on training.",
                    message: "What the law asks",
                  })
                : t({
                    description:
                      "Over the questions about a training that official guides speak of and no law orders for everybody.",
                    message: "What the guides say",
                  })}
            </Headline>
            {views.length > 1 && (
              <LawPlacePicks
                label={t({
                  description: "Read aloud: over the places a law can be seen for.",
                  message: "Where",
                })}
                places={views.map(({ id, name }) => ({ id, name }))}
              />
            )}
            {views.map(({ id, rules }) => (
              <LawPlace id={id} key={id}>
                <LawSources card={card} />
                <LawTexts card={card} texts={rules.texts} />
              </LawPlace>
            ))}
          </div>
          <div>
            {views.map((view) => (
              <LawPlace id={view.id} key={view.id}>
                <PlaceQuestions
                  card={readCardIn(card, view.rules.place)}
                  isFirst={view.id === first}
                  view={view}
                />
              </LawPlace>
            ))}
          </div>
        </div>
      </Field>
    </LawPlaces>
  );
}
