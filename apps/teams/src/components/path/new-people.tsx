import { Day } from "@/components/given/day";
import { getFirstName } from "@/lib/first-name";
import { getFirstMonthPath } from "@/lib/month-paths";
import { getNewPeople, getNewPeopleToMe } from "@/lib/my-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { RoundTick, SayButtons } from "./round-tick";

type Asked = Extract<Awaited<ReturnType<typeof getNewPeopleToMe>>, { status: "ready" }>["data"];

function AskedRow({
  company,
  row: { at, dueOn, isBefore, kind, leads, personId, personName, title, workId },
  today,
}: {
  company: string;
  row: Asked["rows"][number];
  today: Date;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <PersonAvatar person={{ name: personName }} />
      </ListRowLeading>
      <ListRowContent className="py-2.5">
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>
          {leads ? (
            <LearnLink className="hover:underline" href={getFirstMonthPath(company, personId)}>
              {personName}
            </LearnLink>
          ) : (
            personName
          )}
        </ListRowDescription>
      </ListRowContent>
      {(isBefore || (at && Number(dueOn) === Number(today))) && (
        <ListRowTrailing>
          {isBefore ? (
            <Day day={dueOn} today={today} />
          ) : (
            at && formatTimeOfDay({ locale, time: at })
          )}
        </ListRowTrailing>
      )}
      {kind === "say" ? (
        <SayButtons by="asked" company={company} workId={workId} />
      ) : (
        <RoundTick
          by="asked"
          company={company}
          title={t({
            description:
              "Something to do for a new person at work, such as “Coffee together, Noah”.",
            message: "{what}, {name}",
            values: { name: getFirstName(personName), what: title },
          })}
          workId={workId}
        />
      )}
    </ListRow>
  );
}

function AskedRows({ company, rows, today }: Asked & { company: string }) {
  const t = useExtracted();
  const people = new Set(rows.map(({ personId }) => personId));
  const [first] = rows;

  return (
    <PageSection>
      <PageSectionTitle>
        {people.size === 1 && first
          ? t({
              description:
                "Title over what somebody does today for a new person at work. {name} is the new person.",
              message: "For {name}, who’s new",
              values: { name: getFirstName(first.personName) },
            })
          : t({
              description: "Title over what somebody does today for people who are new at work.",
              message: "For people who are new",
            })}
      </PageSectionTitle>
      <ListGroup>
        {rows.map((row) => (
          <AskedRow company={company} key={row.workId} row={row} today={today} />
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** What new people need from whoever is reading, today. Gone once it's done. */
export async function NewPeopleToMe({ params }: { params: Promise<{ company: string }> }) {
  const { company } = await params;
  const asked = await getNewPeopleToMe(company);

  return asked.status === "ready" && asked.data.rows.length > 0 ? (
    <AskedRows company={company} {...asked.data} />
  ) : null;
}

/** Whoever is in their first month, of the people somebody leads. */
export async function NewPeople({ params }: { params: Promise<{ company: string }> }) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);
  const found = await getNewPeople(company);

  if (found.status !== "ready" || found.data.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Title over the people of a team who are in their first month at the company.",
          message: "In their first month",
        })}
      </PageSectionTitle>
      <ListGroup>
        {found.data.map(({ id, name, week }) => (
          <ListRowLink
            end={
              <ListRowTrailing>
                {week > 0 && t("Week {week}", { week: String(week) })}
                <RowChevron />
              </ListRowTrailing>
            }
            href={getFirstMonthPath(company, id)}
            key={id}
          >
            <ListRowLeading>
              <PersonAvatar person={{ name }} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
