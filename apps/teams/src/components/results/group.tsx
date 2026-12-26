import { Faces } from "@/components/app/faces";
import { useDayWords } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { useGivenTitle } from "@/components/given/given-title";
import { GroupGivenMenu } from "@/components/given/group-given-menu";
import { FirstPeople } from "@/components/people/group-menu";
import { getTrainingPath } from "@/lib/lead-paths";
import { getPathPath } from "@/lib/month-paths";
import { getProofPath } from "@/lib/shown-proof";
import { type seeGroup } from "@zoonk/core/teams/giving/see-group";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { CalendarDaysIcon, DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { PersonLink } from "./person-link";

type SeenGroup = z.output<typeof seeGroup.output>;
type Given = SeenGroup["given"][number];

const YEAR = 12;

function useWhen(today: Date): (given: Given) => string {
  const t = useExtracted();
  const words = useDayWords(today);

  const byOf = ({ dueInDays, dueInMonths, dueOn }: Given): string | false => {
    if (dueInMonths !== null) {
      return t({
        description: "By when a new person has to do something: so many months after they start.",
        message:
          "{count, plural, one {# month after they start} other {# months after they start}}",
        values: { count: dueInMonths },
      });
    }

    if (dueInDays !== null) {
      return t({
        description:
          "By when a new person has to do something: so many days after they start there.",
        message: "{days, plural, one {# day after they start} other {# days after they start}}",
        values: { days: dueInDays },
      });
    }

    return (
      dueOn !== null &&
      dueOn >= today &&
      t({
        description:
          "At the end of a row: the day something is for. {day} is a weekday or a date, such as Jan 15.",
        message: "by {day}",
        values: { day: words(dueOn) },
      })
    );
  };

  return (given) => {
    const { everyMonths } = given;

    const again =
      everyMonths &&
      (everyMonths % YEAR === 0
        ? t("{count, plural, one {every year} other {every # years}}", {
            count: everyMonths / YEAR,
          })
        : t("{count, plural, one {every month} other {every # months}}", { count: everyMonths }));

    return [byOf(given), again].filter(Boolean).join(", ");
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
      <ListRowContent>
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
              <PersonLink company={company} key={person.id} person={person} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {runs && people > 0 && (
        <ListGroup>
          <ListRowLink href={getProofPath(company, { groupId: id })}>
            <ListRowIcon>
              <DownloadIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "Row that opens what a company hands to a government inspector who asks for proof of training.",
                  message: "Proof for an inspector",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
    </>
  );
}
