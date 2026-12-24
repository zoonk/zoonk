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
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Building2Icon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Ask = LawCard["asks"][number];

/** The line of every card that asks for a policy in writing. */
const POLICY = "policy";

/** Whose each line is: a lesson of ours, somebody in the room, or the company itself. */
function LineMark({ by, isOpen = false }: Pick<Ask, "by"> & { isOpen?: boolean }) {
  if (by === "lesson") {
    return <StatusMark status={isOpen ? "todo" : "done"} />;
  }

  const Icon = by === "person" ? UserIcon : Building2Icon;
  return <Icon aria-hidden="true" className="text-muted-foreground size-4" />;
}

/** The course is the company's own copy, so our lessons' numbers say nothing about it. */
type Own = { untaughtIds: readonly string[] };

function LineWhere({
  ask,
  card,
  isTaughtHere,
  own,
}: {
  ask: Ask;
  card: LawCard;
  isTaughtHere: boolean;
  own?: Own;
}) {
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

  if (!isTaughtHere) {
    return null;
  }

  if (own) {
    return (
      own.untaughtIds.includes(ask.id) &&
      t({
        description:
          "Beside something a law asks, once the company changed the lesson that taught it.",
        message: "Check it’s still there",
      })
    );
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
export function LawLines({
  action,
  asks,
  card,
  hasPolicy = false,
  isTaughtHere = true,
  own,
}: {
  /** What whoever runs training does with the course. */
  action?: React.ReactNode;
  asks: readonly Ask[];
  card: LawCard;
  /** The company gave us the policy the law asks for, so people read and sign it. */
  hasPolicy?: boolean;
  /** Our lessons teach these. Without them the lines say only what to cover. */
  isTaughtHere?: boolean;
  own?: Own;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const words = useConditionWords();
  const isSigned = ({ id }: Ask) => hasPolicy && id === POLICY;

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
        {action}
      </PageSectionHeader>
      <ListGroup>
        {asks.map((ask) => (
          <ListRow className="items-center" key={ask.id}>
            <ListRowLeading>
              {isSigned(ask) ? (
                <DoneMark />
              ) : (
                <LineMark by={ask.by} isOpen={!isTaughtHere || own?.untaughtIds.includes(ask.id)} />
              )}
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{readWords(ask.words, locale)}</ListRowTitle>
              {ask.for && words(ask.for) && (
                <ListRowDescription>{words(ask.for)}</ListRowDescription>
              )}
            </ListRowContent>
            <ListRowTrailing className="shrink-0">
              {isSigned(ask) ? (
                t({
                  description:
                    "Beside a company's own policy, which its people read and sign here.",
                  message: "Read and signed",
                })
              ) : (
                <LineWhere ask={ask} card={card} isTaughtHere={isTaughtHere} own={own} />
              )}
            </ListRowTrailing>
          </ListRow>
        ))}
        {isTaughtHere && hasLessons(card) && (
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
