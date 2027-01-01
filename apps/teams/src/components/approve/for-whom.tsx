import { useDueValues } from "@/components/given/day";
import { toFacePerson } from "@/components/look/to-face-person";
import { useEvery } from "@/components/required/use-rule-words";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { MailIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { type SeenProposal } from "./proposal";

const FACES = 3;
const FACE_SIZE = 40;

/** Of whoever gets it, for somebody who leads them. Empty for anybody else. */
export type Faces = readonly Parameters<typeof toFacePerson>[0][];

type Given = NonNullable<SeenProposal["give"]>;
type By = NonNullable<Given["by"]>;

function WhoGets({ everyMonths, people, whoeverJoins }: Given) {
  const t = useExtracted();
  const every = useEvery();

  const who = whoeverJoins
    ? t({
        description: "Under a team: how many people get a course, now and later.",
        message:
          "{count, plural, one {# person, and whoever joins later} other {# people, and whoever joins later}}",
        values: { count: people },
      })
    : t("{count, plural, one {# person} other {# people}}", { count: people });

  return [who, everyMonths && every(everyMonths)].filter(Boolean).join(" · ");
}

function ByWhen({ by, today }: { by: By; today: Date }) {
  const t = useExtracted();
  const toDue = useDueValues(today);

  if (by.kind === "monthsIn") {
    return t({
      description: "By when a new person has to do something: so many months after they start.",
      message: "{count, plural, one {# month after they start} other {# months after they start}}",
      values: { count: by.months },
    });
  }

  return by.kind === "day"
    ? t({
        description:
          "When a course is for. {day} is a weekday such as “Friday” or a date such as “January 15”.",
        message: "{isToday, select, yes {for today} other {by {day}}}",
        values: toDue(new Date(by.day)),
      })
    : t({
        description: "When a course is for, counted from each person's first day at work.",
        message: "{count, plural, one {# day after they start} other {# days after they start}}",
        values: { count: by.days },
      });
}

export async function ForWhom({
  faces,
  give,
  message,
  today,
}: Pick<SeenProposal, "give" | "message" | "today"> & { faces: Faces }) {
  if (!give && !message) {
    return null;
  }

  const t = await getExtracted();

  const toNames = (groups: { name: string }[] | null) =>
    groups === null ? t("Everybody") : groups.map(({ name }) => name).join(", ");

  const toCount = (count: number) =>
    t("{count, plural, one {# person} other {# people}}", { count });

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "[audience] Title over who gets what an AI made.",
          id: "documentAudience",
          message: "For",
        })}
      </PageSectionTitle>
      <ListGroup>
        {give && (
          <ListRow className="items-center">
            {faces.length > 0 ? (
              <FaceStack
                count={give.people}
                most={FACES}
                people={faces.map((person) => toFacePerson(person))}
                size={FACE_SIZE}
              />
            ) : (
              <ListRowIcon>
                <UsersIcon />
              </ListRowIcon>
            )}
            <ListRowContent>
              <ListRowTitle>{toNames(give.groups)}</ListRowTitle>
              {give.thing && <ListRowDescription>{give.thing}</ListRowDescription>}
              <ListRowDescription>
                <WhoGets {...give} />
              </ListRowDescription>
            </ListRowContent>
            {give.by && (
              <ListRowTrailing>
                <ByWhen by={give.by} today={today} />
              </ListRowTrailing>
            )}
          </ListRow>
        )}
        {message && (
          <ListRow>
            <ListRowIcon>
              <MailIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle className="font-normal">{message.words}</ListRowTitle>
              <ListRowDescription>
                {[toNames(message.groups), toCount(message.people), message.thing]
                  .filter(Boolean)
                  .join(" · ")}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        )}
      </ListGroup>
    </PageSection>
  );
}
