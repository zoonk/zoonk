import { useLawOften } from "@/components/required/use-rule-words";
import { type AllLaws, type FoundLaw } from "@/lib/law-finder";
import { getLawLocales, getLawPath, listUnnamedStates } from "@/lib/laws";
import { getLawPicture } from "@zoonk/core/requirements/law-pictures";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Headline } from "@zoonk/ui/components/poster-field";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { PresentationIcon, RepeatIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { useReadMonth } from "../law-coverage";
import { useLawTitle } from "../law-titles";
import { useLawPlaceName } from "../law-words";
import { FinderRegion } from "./finder-region";

const PICTURE_SIZE = 72;

/** How often, and whether a person teaches it. Where the law leaves it open, or we didn't read it, nothing. */
function LawLine({ law: { card, isInPerson, often } }: { law: FoundLaw }) {
  const t = useExtracted();
  const oftenOf = useLawOften();

  if (card.basis === "maybe") {
    return t({
      description:
        "Under a training in a list of laws, when some of a country's states order it and we don't know all that do.",
      message: "Some states ask",
    });
  }

  const person = isInPerson
    ? t({
        description: "Beside a part of a training that a person teaches, never a screen.",
        message: "In person",
      })
    : null;

  const isSaid = often && often.often !== "notRead" && often.often !== "companysChoice";
  const time = isSaid ? oftenOf(often) : null;
  const Icon = isInPerson ? PresentationIcon : RepeatIcon;
  const words = [person, time].filter(Boolean).join(", ");

  return (
    words && (
      <>
        <Icon aria-hidden="true" />
        <span>{words}</span>
      </>
    )
  );
}

function LawCover({ law }: { law: FoundLaw }) {
  const { card, codes } = law;
  const locale = useAppLocale();
  const titleOf = useLawTitle();
  const placeOf = useLawPlaceName();
  const shown = getLawLocales(card).includes(locale) ? undefined : DEFAULT_LOCALE;
  const states = listUnnamedStates(card).map((place) => placeOf(place));

  return (
    <li data-in={codes.join(" ")} data-work={card.work?.join(" ")}>
      <Link href={getLawPath(card)} locale={shown} prefetch={false}>
        <LessonPicture
          loading="lazy"
          picture={getSticker(getLawPicture(card))}
          size={PICTURE_SIZE}
        />
        <span>
          <b>{titleOf(card.id, card.name)}</b>
          <small>
            <LawLine law={law} />
          </small>
          {states.length > 0 && <small data-slot="law-states">{states.join(", ")}</small>}
        </span>
      </Link>
    </li>
  );
}

function LawCovers({ laws, title }: { laws: readonly FoundLaw[]; title: ReactNode }) {
  return (
    laws.length > 0 && (
      <section>
        {title}
        <ul className="teams-found">
          {laws.map((law) => (
            <LawCover key={law.card.id} law={law} />
          ))}
        </ul>
      </section>
    )
  );
}

export function FoundLaws({
  found: { advised, asked },
  member,
}: {
  found: AllLaws;
  /** The country of the union picked before anybody does. */
  member: string;
}) {
  const t = useExtracted();
  const monthOf = useReadMonth();

  return (
    <>
      <LawCovers
        laws={asked}
        title={
          <div className="teams-found-title">
            <Headline size="small">
              {t({
                description: "Over the questions about one law on training.",
                message: "What the law asks",
              })}
            </Headline>
            <FinderRegion member={member} />
          </div>
        }
      />
      <LawCovers
        laws={advised}
        title={
          <Headline as="h2" size="goal">
            {t({
              description:
                "Over trainings that help a company and that no law orders for everybody, such as one on AI.",
              message: "No law asks every company for these",
            })}
          </Headline>
        }
      />
      <p className="st-note">
        {t({
          description:
            "Over a list of trainings laws ask for, by place, about how far it goes. {month} is when we read them, such as December 2026.",
          message:
            "Not every law is here. We read these in {month}. A country, state, city or licensed trade may ask for more.",
          values: { month: monthOf([...asked, ...advised].map(({ card }) => card)) },
        })}
      </p>
    </>
  );
}
