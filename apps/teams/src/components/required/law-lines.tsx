import { useConditionWords } from "@/components/laws/law-words";
import { listLessons } from "@/components/laws/list-lessons";
import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Building2Icon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Ask = LawCard["asks"][number];

/** Whose each line is: a lesson of ours, somebody in the room, or the company itself. */
function LineMark({ by }: Pick<Ask, "by">) {
  if (by === "lesson") {
    return <DoneMark />;
  }

  const Icon = by === "person" ? UserIcon : Building2Icon;
  return <Icon aria-hidden="true" className="text-muted-foreground size-4" />;
}

function LineWhere({ ask, card }: { ask: Ask; card: LawCard }) {
  const t = useExtracted();
  const lessons = listLessons(card, ask);

  if (ask.by === "person") {
    return t({
      description: "Beside a part of a training that a person teaches, never a screen.",
      message: "In person",
    });
  }

  if (ask.by === "company") {
    return t({
      description:
        "Beside something a law asks that the company itself has to do, and no course can.",
      message: "Yours to do",
    });
  }

  return hasLessons(card) && lessons.length === card.lessons.length
    ? t({
        description: "Beside something a law asks that every lesson of a course covers.",
        message: "Every lesson",
      })
    : t("{count, plural, one {Lesson {numbers}} other {Lessons {numbers}}}", {
        count: lessons.length,
        numbers: lessons.join(", "),
      });
}

/** Each thing the law asks and where it is, so nobody has to believe us. */
export function LawLines({ asks, card }: { asks: readonly Ask[]; card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const words = useConditionWords();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {card.basis === "law"
            ? t({
                description: "Over the questions about one law on training.",
                message: "What the law asks",
              })
            : t({
                description:
                  "Over the questions about a training that official guides speak of and no law orders for everybody.",
                message: "What the guides say",
              })}
        </PageSectionTitle>
      </PageSectionHeader>
      <ListGroup>
        {asks.map((ask) => (
          <ListRow className="items-center" key={ask.id}>
            <ListRowLeading>
              <LineMark by={ask.by} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{readWords(ask.words, locale)}</ListRowTitle>
              {ask.for && words(ask.for) && (
                <ListRowDescription>{words(ask.for)}</ListRowDescription>
              )}
            </ListRowContent>
            <ListRowTrailing className="shrink-0">
              <LineWhere ask={ask} card={card} />
            </ListRowTrailing>
          </ListRow>
        ))}
        {hasLessons(card) && (
          <ListRow className="items-center">
            <ListRowLeading>
              <DoneMark />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "The end of a course on a law: a short test about all its lessons.",
                  message: "Questions on all of it",
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="shrink-0">
              {t({
                description: "Where a course's test is: after its last lesson.",
                message: "At the end",
              })}
            </ListRowTrailing>
          </ListRow>
        )}
      </ListGroup>
    </PageSection>
  );
}
