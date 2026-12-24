import { Faces } from "@/components/app/faces";
import { useDayWords } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { useGivenTitle } from "@/components/given/given-title";
import { GroupGivenMenu } from "@/components/given/group-given-menu";
import { FirstPeople } from "@/components/people/group-menu";
import { getPersonPath, getTrainingPath } from "@/lib/lead-paths";
import { getPathPath } from "@/lib/month-paths";
import { type seeGroup } from "@zoonk/core/teams/giving/see-group";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type SeenGroup = z.output<typeof seeGroup.output>;
type Given = SeenGroup["given"][number];

const YEAR = 12;

/** By when and how often: "7 days after they start, then every year". */
function useWhen(today: Date): (given: Given) => string {
  const t = useExtracted();
  const words = useDayWords(today);

  return ({ dueInDays, dueOn, everyMonths }) => {
    const by =
      dueInDays === null
        ? dueOn &&
          dueOn >= today &&
          t({
            description:
              "At the end of a row: the day something is for. {day} is a weekday or a date, such as Jan 15.",
            message: "by {day}",
            values: { day: words(dueOn) },
          })
        : t({
            description:
              "By when a new person has to do something: so many days after they start there.",
            message: "{days, number} days after they start",
            values: { days: dueInDays },
          });

    const again =
      everyMonths &&
      (everyMonths % YEAR === 0
        ? t("{count, plural, one {every year} other {every # years}}", {
            count: everyMonths / YEAR,
          })
        : t("{count, plural, one {every month} other {every # months}}", { count: everyMonths }));

    return [by, again].filter(Boolean).join(", ");
  };
}

function GivenRow({
  company,
  given,
  runs,
  today,
}: {
  company: string;
  given: Given;
  runs: boolean;
  today: Date;
}) {
  const titleOf = useGivenTitle();
  const whenOf = useWhen(today);
  const title = titleOf(given);
  const when = whenOf(given);

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <GivenIcon isRequired={given.isRequired} kind={given.kind} />
      </ListRowIcon>
      <ListRowContent className={when ? "py-2.5" : undefined}>
        <ListRowTitle>
          {given.trainingId ? (
            <LearnLink
              className="hit-area relative hover:underline"
              href={getTrainingPath(company, given.trainingId)}
            >
              {title}
            </LearnLink>
          ) : (
            title
          )}
        </ListRowTitle>
        {when && <ListRowDescription>{when}</ListRowDescription>}
      </ListRowContent>
      {(runs || !given.forEveryone) && (
        <GroupGivenMenu
          assignmentId={given.id}
          company={company}
          day={given}
          hasDay={given.kind !== "language"}
          title={title}
          today={today}
          whoeverJoins={given.whoeverJoins}
        />
      )}
    </ListRow>
  );
}

/** What whoever joins gets, day by day. Its page is for whoever writes it. */
function MonthRow({
  company,
  path,
  writes,
}: {
  company: string;
  path: SeenGroup["paths"][number];
  writes: boolean;
}) {
  const words = (
    <>
      <ListRowIcon>
        <CalendarDaysIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{path.title}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return writes ? (
    <ListRowLink href={getPathPath(company, path.id)}>{words}</ListRowLink>
  ) : (
    <ListRow>{words}</ListRow>
  );
}

/** Who's in a team, what whoever joins it gets, and who leads it. */
export function Group({
  company,
  faces,
  given,
  id,
  leads,
  name,
  paths,
  people,
  runs,
  today,
  writes,
}: SeenGroup & { company: string; runs: boolean; writes: boolean }) {
  const t = useExtracted();

  return (
    <>
      {people === 0 && runs && <FirstPeople company={company} group={{ id, name }} />}
      {people > 0 && <Faces more={people - faces.length} people={faces} size="lg" />}
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over the courses each person of a team is given.",
            message: "Everyone here gets",
          })}
        </PageSectionTitle>
        {given.length > 0 ? (
          <ListGroup>
            {given.map((item) => (
              <GivenRow company={company} given={item} key={item.id} runs={runs} today={today} />
            ))}
          </ListGroup>
        ) : (
          <p className="text-muted-foreground text-sm">{t("Nothing yet")}</p>
        )}
      </PageSection>
      {paths.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over the first months whoever joins a team gets.",
              message: "Whoever joins gets",
            })}
          </PageSectionTitle>
          <ListGroup>
            {paths.map((path) => (
              <MonthRow company={company} key={path.id} path={path} writes={writes} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {leads.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "Title over whoever leads a team.", message: "Leads" })}
          </PageSectionTitle>
          <ListGroup>
            {leads.map((person) => (
              <ListRowLink href={getPersonPath(company, person.id)} key={person.id}>
                <ListRowLeading>
                  <PersonAvatar person={person} />
                </ListRowLeading>
                <ListRowContent>
                  <ListRowTitle>{person.name}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
