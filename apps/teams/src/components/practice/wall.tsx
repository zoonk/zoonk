import { PracticeCard, PracticeCardAdd } from "@/components/look/practice-card";
import { getCompanyPath } from "@/lib/company-paths";
import { getPracticePath } from "@/lib/learn-paths";
import { getSituationPagePath } from "@/lib/practice-paths";
import { type listMyPractices } from "@zoonk/core/practice/list-practices";
import { type seeTeamPractice } from "@zoonk/core/practice/see-team";
import { type listSituations } from "@zoonk/core/practice/situations";
import { CourseChip } from "@zoonk/learn/_components/course-cover";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useWho } from "./practice-words";
import { ReadyCard } from "./ready-card";

type Mine = z.output<typeof listMyPractices.output>;
type Company = z.output<typeof listSituations.output>;
type Team = z.output<typeof seeTeamPractice.output>["situations"];

function Tried({ team, id }: { id: string; team: Team }) {
  const of = team.find((practiced) => practiced.id === id);
  return of ? <PeopleMeter done={of.done} total={of.given} /> : null;
}

/** Opens the practice's own page: who tried it, and giving it. */
function PageCard({
  children,
  company,
  practice: { id, person, says, starts },
}: {
  children: React.ReactNode;
  company: string;
  practice: Pick<Company["yours"][number], "id" | "person" | "says" | "starts">;
}) {
  const who = useWho();

  return (
    <PracticeCard
      mood={starts}
      open={{ href: getSituationPagePath({ company, situationId: id }) }}
      person={person}
      says={says}
      who={who(person)}
    >
      {children}
    </PracticeCard>
  );
}

/** What waits for them past the first, then whoever they can practice with whenever they like. */
export function MyCards({
  company,
  given,
  open,
  team,
}: Pick<Mine, "given" | "open"> & {
  company: string;
  /** Of whoever leads people: how many of theirs tried each. */
  team: Team;
}) {
  const who = useWho();

  const mine = new Set([
    ...given.map(({ situationId }) => situationId),
    ...open.map(({ id }) => id),
  ]);

  return (
    <>
      {given.map(({ person, says, situationId, starts, workId }) => (
        <PracticeCard
          key={workId}
          mood={starts}
          open={{ href: getPracticePath({ company, situationId, workId }) }}
          person={person}
          says={says}
          who={who(person)}
        >
          <Tried id={situationId} team={team} />
        </PracticeCard>
      ))}
      {open.map(({ id, isDone, person, says, starts }) => (
        <PracticeCard
          key={id}
          mood={starts}
          open={{ href: getPracticePath({ company, situationId: id }) }}
          person={person}
          says={says}
          state={isDone ? "done" : undefined}
          who={who(person)}
        >
          <Tried id={id} team={team} />
        </PracticeCard>
      ))}
      {team
        .filter(({ id }) => !mine.has(id))
        .map((practice) => (
          <PageCard company={company} key={practice.id} practice={practice}>
            <Tried id={practice.id} team={team} />
          </PageCard>
        ))}
    </>
  );
}

/** Everybody the company has, its drafts first, then the ready ones it doesn't use yet. */
export function CompanyCards({
  company,
  ready,
  team,
  yours,
}: Pick<Company, "ready" | "yours"> & { company: string; team: Team }) {
  const t = useExtracted();

  const sorted = [
    ...yours.filter(({ isDraft }) => isDraft),
    ...yours.filter(({ isDraft }) => !isDraft),
  ];

  return (
    <>
      {sorted.map((practice) => (
        <PageCard company={company} key={practice.id} practice={practice}>
          {practice.isDraft ? (
            <CourseChip>
              {t({
                description: "Beside a conversation to practice that isn't ready to give yet.",
                message: "Draft",
              })}
            </CourseChip>
          ) : (
            <Tried id={practice.id} team={team} />
          )}
        </PageCard>
      ))}
      {ready.map(({ id, person, says, starts }) => (
        <ReadyCard
          company={company}
          key={id}
          person={person}
          readyId={id}
          says={says}
          starts={starts}
        />
      ))}
    </>
  );
}

/** The conversations somebody made for themselves, and the way to one more. No list of the company's has them. */
export function OwnCards({
  canChat,
  company,
  mine,
}: {
  canChat: boolean;
  company: string;
  mine: Mine["mine"];
}) {
  const t = useExtracted();
  const who = useWho();

  const onlyYou = t({
    description: "Under something at work that no company sees.",
    message: "Only you see it",
  });

  return (
    <>
      {mine.map(({ person, runId, says, starts }) => (
        <PracticeCard
          key={runId}
          mood={starts}
          open={{ href: getCompanyPath(company, `/practice/run/${runId}`) }}
          person={person}
          says={says}
          who={who(person)}
        >
          <span className="basis-full">{onlyYou}</span>
        </PracticeCard>
      ))}
      {canChat && (
        <PracticeCardAdd note={onlyYou} open={{ href: getCompanyPath(company, "/practice/own") }}>
          {t({
            description:
              "The last card among people to practice with: a conversation of one's own that nobody else sees.",
            message: "Somebody of your own",
          })}
        </PracticeCardAdd>
      )}
    </>
  );
}
