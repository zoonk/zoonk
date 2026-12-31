import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type Place } from "@zoonk/core/requirements/where";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type Ask, LawLine, usePlainLine } from "./law-line";

/** What a person has to teach, never a screen. */
export function PersonLines({
  asks,
  card,
  place,
  recordHref,
}: {
  asks: readonly Ask[];
  card: LawCard;
  place?: Place;
  recordHref?: string;
}) {
  const t = useExtracted();
  const toLine = usePlainLine(card, place);

  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>
            {t({
              description: "Beside a training that a person has to teach, never a screen.",
              message: "Taught in person",
            })}
          </PageSectionTitle>
          {recordHref && (
            <LearnLink
              className={buttonVariants({ edge: "end", size: "sm", variant: "ghost" })}
              href={recordHref}
            >
              {t({
                description:
                  "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
                message: "Record a class",
              })}
            </LearnLink>
          )}
        </PageSectionHeader>
        <ListGroup>
          {asks.map((ask) => (
            <LawLine key={ask.id} line={toLine(ask)} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

/** What it asks of the company itself, to be read before there's a training to tick it on. */
export function CompanyLines({
  askIds,
  card,
  place,
}: {
  askIds: readonly string[];
  card: LawCard;
  place: Place;
}) {
  const t = useExtracted();
  const toLine = usePlainLine(card, place);
  const asks = card.asks.filter(({ by, id }) => by === "company" && askIds.includes(id));

  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
            message: "Your part",
          })}
        </PageSectionTitle>
        <ListGroup>
          {asks.map((ask) => (
            <LawLine key={ask.id} line={toLine(ask)} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
