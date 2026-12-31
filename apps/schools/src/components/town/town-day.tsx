import { canAddSchools } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { ADD_SCHOOLS_PATH, getInviteLeadersPath } from "@/lib/town-paths";
import { getTownTests } from "@zoonk/core/schools/rounds/town-tests";
import {
  type TownSchools as Town,
  getTownChoices,
  getTownSchools,
  getTownStart,
} from "@zoonk/core/schools/town/get-town";
import { type TownStart } from "@zoonk/core/schools/town/town-start";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CardFrame } from "../today/card-frame";
import { TownTests } from "../today/town-tests";
import { AskedSchools } from "./asked-schools";
import { PickSchools } from "./pick-schools";
import { SaidYesSchools } from "./said-yes";
import { TownFirstStep } from "./town-first-step";
import { TownSchools } from "./town-schools";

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

/** How many of its schools nobody was invited to run yet, and the way to invite them all. */
async function ToInvite({ count }: { count: number }) {
  const t = await getExtracted();

  return (
    <CardFrame>
      <h2 className="text-2xl font-semibold tracking-tight text-balance">
        {t(
          "{count, plural, one {Who runs your new school?} other {Who runs each of your # new schools?}}",
          { count },
        )}
      </h2>
      {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page. */}
      <LearnLink className={buttonVariants({ size: "xl" })} href={getInviteLeadersPath()}>
        {t({ description: "Emails an invitation to one person.", message: "Invite" })}
      </LearnLink>
    </CardFrame>
  );
}

/** An empty town picks its schools right here. */
async function FirstSchools({ townId }: { townId: string }) {
  const [t, choices] = await Promise.all([getExtracted(), getTownChoices(townId)]);

  return (
    choices.status === "ready" && (
      <PageSection className="gap-5">
        <PageSectionTitle>{t("Which schools are yours?")}</PageSectionTitle>
        <PickSchools first={choices.data} townId={townId} />
      </PageSection>
    )
  );
}

/** What a town's office opens every morning, from the day it has no school. */
export function TownDay({
  schools,
  start,
  tests,
  townId,
}: NonNullable<Awaited<ReturnType<typeof readTown>>>) {
  if (start && start.confirmed !== "yes" && !start.hasSchools) {
    return <TownFirstStep confirmed={start.confirmed} />;
  }

  const uninvited = (start?.waiting ?? []).filter(({ invited, isAsked }) => !invited && !isAsked);

  const saidYes = (start?.asks ?? []).flatMap(({ by, ...ask }) => (by ? [{ ...ask, by }] : []));
  const asks = (start?.asks ?? []).filter(({ by }) => !by);

  return (
    <>
      {saidYes.length > 0 && <SaidYesSchools schools={saidYes} townId={townId} />}
      {start?.confirmed === "yes" && uninvited.length > 0 && <ToInvite count={uninvited.length} />}
      {tests && <TownTests {...tests} />}
      {schools && <TownSchools town={schools} uninvitedIds={uninvited.map(({ id }) => id)} />}
      {asks.length > 0 && <AskedSchools asks={asks} />}
      {start?.confirmed === "yes" && !start.hasSchools && <FirstSchools townId={townId} />}
    </>
  );
}

/** Beside the title, once the town has schools to look at. */
export async function AddSchoolsLink() {
  const t = await getExtracted();

  return (
    <LearnLink
      className={buttonVariants({ size: "lg", variant: "outline" })}
      href={ADD_SCHOOLS_PATH}
    >
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t("Add schools")}
    </LearnLink>
  );
}
