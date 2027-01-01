import { useFirstView } from "@/components/laws/law-by-place";
import { useLawFacts } from "@/components/laws/law-facts";
import { getLawPicture } from "@zoonk/core/requirements/law-pictures";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules } from "@zoonk/core/requirements/rules";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { getSticker } from "@zoonk/learn/stickers/stickers";

const PICTURE_SIZE = 256;

function FourFacts({
  card,
  place,
  rules,
  title,
}: {
  card: LawCard;
  /** Said where another place has facts of its own. */
  place?: string;
  rules: LawRules;
  title?: string;
}) {
  const facts = useLawFacts({ card, rules });

  return (
    <aside className="st-card teams-law-four">
      <LessonPicture loading="lazy" picture={getSticker(getLawPicture(card))} size={PICTURE_SIZE} />
      {title && <h3>{title}</h3>}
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

/** A law's picture, large, over what it says in four short lines, as the product shows it. */
export function LawFourCard({
  card,
  title,
}: {
  card: LawCard;
  /** Its name, where nothing beside the card says it. */
  title?: string;
}) {
  const { name: place, rules } = useFirstView(card);
  return rules && <FourFacts card={card} place={place} rules={rules} title={title} />;
}
