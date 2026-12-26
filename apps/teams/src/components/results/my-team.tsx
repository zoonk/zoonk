import { EmptyPlace } from "@/components/app/empty-place";
import { GivenIcon } from "@/components/given/given-icon";
import { PickFrom } from "@/components/people/pick-from";
import { PickedBar } from "@/components/people/picked-bar";
import { PickingProvider } from "@/components/people/picking";
import { getPersonPath, getShownPath, getTrainingPath } from "@/lib/lead-paths";
import { findWhoseDay } from "@zoonk/core/teams/results/_utils/whose-day";
import { type seeMyTeam } from "@zoonk/core/teams/results/see-my-team";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { EarIcon, PlayIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { StateMark } from "./state-mark";
import { ToTeach } from "./to-teach";
import { WriteTo } from "./write-to";

type SeenTeam = z.output<typeof seeMyTeam.output>;
type InCompany = { company: string };

const HEAD_CLASS = "text-muted-foreground px-0.5 pb-2 align-top text-xs font-medium";

function ThingName({ company, thing }: InCompany & { thing: SeenTeam["things"][number] }) {
  const { id, isRequired, kind, title } = thing;

  const name = (
    <>
      <span className="[&_svg]:size-4">
        <GivenIcon isRequired={isRequired} kind={kind} />
      </span>
      <span className="line-clamp-4 w-full text-balance wrap-break-word sm:line-clamp-2">
        {title}
      </span>
    </>
  );

  const className = "flex flex-col items-center gap-1 text-center";

  return kind === "training" ? (
    <LearnLink className={`${className} hover:text-foreground`} href={getTrainingPath(company, id)}>
      {name}
    </LearnLink>
  ) : (
    <span className={className}>{name}</span>
  );
}

function PersonStates({
  company,
  person: { id, name, states },
  things,
}: InCompany & { person: SeenTeam["people"][number]; things: SeenTeam["things"] }) {
  return (
    <tr className="border-border border-b last:border-b-0">
      <th className="p-0 text-start font-medium" scope="row">
        <LearnLink
          className="flex h-13 min-w-0 items-center gap-3 text-sm hover:underline"
          href={getPersonPath(company, id)}
        >
          <PersonAvatar person={{ name }} />
          <span className="truncate">{name}</span>
        </LearnLink>
      </th>
      {states.map((state, index) => (
        <td className="p-0" key={things[index]?.id}>
          <span className="flex justify-center">{state && <StateMark state={state} />}</span>
        </td>
      ))}
    </tr>
  );
}

/** Never a score. */
function TeamTable({ company, more, people, things }: InCompany & SeenTeam) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-border border-b">
            <th scope="col">
              <span className="sr-only">{t({ id: "coworkers", message: "People" })}</span>
            </th>
            {things.map((thing) => (
              <th className={`${HEAD_CLASS} w-18 sm:w-36`} key={thing.id} scope="col">
                <ThingName company={company} thing={thing} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((person) => (
            <PersonStates company={company} key={person.id} person={person} things={things} />
          ))}
        </tbody>
      </table>
      {more > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "Under a list of a team's first people: how many it leaves out.",
            message: "{count, plural, one {# more person} other {# more people}}",
            values: { count: more },
          })}
        </p>
      )}
    </div>
  );
}

function ShownRow({ company, shown }: InCompany & { shown: SeenTeam["shown"][number] }) {
  const t = useExtracted();

  return (
    <ListRowLink href={getShownPath({ company, from: "team", shownId: shown.id })}>
      <ListRowIcon>
        <PlayIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description:
              "Row that opens a practice somebody picked to show to whoever leads them. {name} is that person.",
            message: "{name} wants to show you one",
            values: { name: shown.from },
          })}
        </ListRowTitle>
        {shown.title && <ListRowDescription>{shown.title}</ListRowDescription>}
      </ListRowContent>
    </ListRowLink>
  );
}

export function MyTeam({
  children,
  company,
  wrote,
  ...team
}: InCompany &
  Pick<React.ComponentProps<typeof WriteTo>, "wrote"> &
  SeenTeam & { children?: React.ReactNode }) {
  const t = useExtracted();
  const { hard, now, people, shown, things, today } = team;

  if (people.length === 0) {
    return <EmptyPlace icon={UsersIcon} title={t("Nobody in your team yet")} />;
  }

  const title = (
    <PageSectionTitle>
      {t({
        description: "Title of a table of the people somebody leads and what each was given.",
        message: "This week",
      })}
    </PageSectionTitle>
  );

  return (
    <PickingProvider>
      {people.length > 1 ? (
        <PickFrom people={people.map(({ id, name }) => ({ groups: [], id, name }))} title={title}>
          <TeamTable company={company} {...team} />
        </PickFrom>
      ) : (
        <PageSection>
          {title}
          <TeamTable company={company} {...team} />
        </PageSection>
      )}
      {things.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "On the page of somebody who leads a team that was given nothing.",
            message: "Nothing given yet",
          })}
        </p>
      )}
      {children}
      {now?.isInPerson && (
        <ToTeach
          company={company}
          thing={{ ...now, ...findWhoseDay(now.people, today) }}
          today={today}
        />
      )}
      {now && !now.isInPerson && (
        <WriteTo
          company={company}
          key={now.id}
          thing={{ ...now, ...findWhoseDay(now.people, today) }}
          today={today}
          wrote={wrote}
        />
      )}
      {(hard || shown.length > 0) && (
        <ListGroup>
          {hard && (
            <ListRow>
              <ListRowIcon>
                <EarIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description: "Row with the subject most people of a team get wrong at first.",
                    message: "Hard for your team",
                  })}
                </ListRowTitle>
                <ListRowDescription>{hard}</ListRowDescription>
              </ListRowContent>
              <ListRowTrailing>
                {t({
                  description: "When what's hard for a team is counted again: each Monday.",
                  message: "New on Mondays",
                })}
              </ListRowTrailing>
            </ListRow>
          )}
          {shown.map((practice) => (
            <ShownRow company={company} key={practice.id} shown={practice} />
          ))}
        </ListGroup>
      )}
      <PickedBar company={company} />
    </PickingProvider>
  );
}
