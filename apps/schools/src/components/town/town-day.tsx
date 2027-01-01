import { canAddSchools } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { ADD_SCHOOLS_PATH } from "@/lib/town-paths";
import { getTownTests } from "@zoonk/core/schools/rounds/town-tests";
import {
  type TownSchools as Town,
  getTownSchool,
  getTownSchools,
  getTownStart,
} from "@zoonk/core/schools/town/get-town";
import { type TownStart } from "@zoonk/core/schools/town/town-start";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { SaidYesSchools } from "./said-yes";
import { SchoolCards } from "./school-cards";
import { type LeaderToCall, TownCovers, TownWaiting } from "./town-covers";
import { TownFirstStep } from "./town-first-step";

const NO_SCHOOLS: Town["schools"] = [];
const NO_IDS: readonly string[] = [];

/** Its schools as they are today, with the ones that have no plan of any kind since nobody came in to them yet. */
function withWaiting(town: Town | null, start: TownStart | null): Town | null {
  // One that whoever opened it was asked about is under what the town waits for.
  const asked = new Set(
    start?.asks.flatMap(({ ownId, saidNo }) => (ownId && !saidNo ? ownId : [])),
  );

  const listed = (town?.schools ?? []).filter(({ id }) => !asked.has(id));
  const known = new Set(listed.map(({ id }) => id));

  const waiting = (start?.waiting ?? [])
    .filter(({ id }) => !known.has(id) && !asked.has(id))
    .map(({ color, crestUrl, id, name }) => ({
      color,
      crestUrl,
      here: null,
      id,
      lateAt: null,
      name,
      start: "nobodyIn" as const,
      students: null,
      testToGive: null,
    }));

  const schools = [...listed, ...waiting].toSorted((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );

  return schools.length > 0 ? { asOf: town?.asOf ?? new Date().toISOString(), schools } : null;
}

/** A town's schools and the tests they're taking. Whoever leads one school has theirs in Results, beside a full day. */
export async function readTown(current: CurrentSchool | null) {
  if (current?.school.kind !== "network") {
    return null;
  }

  const { areas, school } = current;
  const adds = canAddSchools(areas);

  const [answer, tests, started] = await Promise.all([
    areas.classes || adds ? getTownSchools(school.id) : null,
    areas.rounds ? getTownTests(school.id) : null,
    adds ? getTownStart(school.id) : null,
  ]);

  const start = started?.status === "ready" ? started.data : null;
  const schools = withWaiting(answer?.status === "ready" ? answer.data : null, start);

  return start || schools || tests?.tests.length
    ? { schools, start, tests, townId: school.id }
    : null;
}

/** Before the first school: which ones are the town's. */
async function FirstSchools() {
  const t = await getExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={ADD_SCHOOLS_PATH} size="lg">
            {t("Add schools")}
          </EnterLink>
        }
        picture={getKindPicture("school")}
        title={t("Which schools are yours?")}
      />
    </CoverShelf>
  );
}

/** Who runs the first school that owes its attendance, so its town calls from the day itself. */
async function readLeaderToCall(
  schools: Town | null,
): Promise<Partial<Record<string, LeaderToCall>>> {
  const asOf = Date.parse(schools?.asOf ?? "");

  const late = schools?.schools.find(
    ({ lateAt, start }) => start === "ready" && lateAt !== null && Date.parse(lateAt) <= asOf,
  );

  const answer = late ? await getTownSchool(late.id) : null;
  const leaders = answer?.status === "ready" ? (answer.data.school.leaders ?? []) : [];
  const leader = leaders.find(({ phone }) => phone !== null);

  return late && leader?.phone
    ? { [late.id]: { name: leader.name, phone: leader.phone, phoneShown: leader.phoneShown } }
    : {};
}

type TownRead = NonNullable<Awaited<ReturnType<typeof readTown>>>;

/** What its office has to do, which Today shows the first of and its own page all of. */
function toFacts({ schools, start, tests }: TownRead) {
  const uninvited = (start?.waiting ?? []).filter(({ invited, isAsked }) => !invited && !isAsked);

  return {
    asOf: schools?.asOf ?? new Date().toISOString(),
    schools: schools?.schools ?? NO_SCHOOLS,
    tests,
    uninvitedIds: start?.confirmed === "yes" ? uninvited.map(({ id }) => id) : NO_IDS,
  };
}

/** Everything that waits for a town's office. */
export function TownWaitingList(town: TownRead) {
  return <TownWaiting {...toFacts(town)} />;
}

/** What a town's office opens every morning, from the day it has no school. */
export async function TownDay(town: TownRead) {
  const { schools, start, townId } = town;

  if (start && start.confirmed !== "yes" && !start.hasSchools) {
    return <TownFirstStep confirmed={start.confirmed} />;
  }

  if (start?.confirmed === "yes" && !start.hasSchools) {
    return (
      <>
        <FirstSchools />
        <SchoolCards schools={NO_SCHOOLS} />
      </>
    );
  }

  const facts = toFacts(town);
  const saidYes = (start?.asks ?? []).flatMap(({ by, ...ask }) => (by ? [{ ...ask, by }] : []));

  // Somebody said they run a school, and only this office knows: nobody there sees a thing until it answers.
  return (
    <>
      {saidYes.length > 0 && <SaidYesSchools schools={saidYes} townId={townId} />}
      <TownCovers {...facts} leaderOf={await readLeaderToCall(schools)} />
      <SchoolCards schools={facts.schools} />
    </>
  );
}

/** Once the town has schools to look at: beside the title, or an icon in a phone's bar where the page has no title. */
export async function AddSchoolsLink({ at = "title" }: { at?: "bar" | "title" }) {
  const t = await getExtracted();

  return at === "bar" ? (
    <LearnLink
      aria-label={t("Add schools")}
      className={buttonVariants({ size: "icon-bar", variant: "ghost" })}
      href={ADD_SCHOOLS_PATH}
    >
      <PlusIcon aria-hidden="true" className="size-5" />
    </LearnLink>
  ) : (
    <LearnLink
      className={buttonVariants({ size: "lg", variant: "outline" })}
      href={ADD_SCHOOLS_PATH}
    >
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t("Add schools")}
    </LearnLink>
  );
}
