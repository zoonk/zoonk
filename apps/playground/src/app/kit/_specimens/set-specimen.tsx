"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { ReturningRow } from "@zoonk/learn/_components/returning-row";
import { FollowingSetRow, StopRow, StopRows } from "@zoonk/learn/_components/stop-row";
import { WeekDaysRow } from "@zoonk/learn/_components/week-days-row";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { MissionsRow } from "@zoonk/learn/missions/missions-row";
import { type GoalNextStudy, getSetRows } from "@zoonk/learn/session/set-stops";
import { TodayPathStage } from "@zoonk/learn/today/today-path-stage";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";
import { TODAY_MISSIONS, TODAY_WEEK, readSet } from "./next-fixtures";
import { SpecimenPage } from "./specimen-page";

const succeed = () => Promise.resolve(true);

const FIXTURE_BY_STATE: Readonly<Record<string, string>> = {
  active: "lesson-under-way",
  call: "call-closes-the-unit",
  first: "first-block",
  mid: "mid-block-review-later",
  mistakes: "mistakes-waiting",
  mistakesActive: "mistakes-under-way",
  mock: "mock-next",
  returning: "returning-lesson",
  review: "review-next",
  test: "test-next",
  writing: "lesson-being-written",
};

const LINKS = {
  hrefs: {
    areaPractice: () => "#",
    buddy: "#",
    call: () => "#",
    mistakePractice: "#",
    mockChooser: "#",
    pronunciation: "#",
  },
  openStop: succeed,
};

function withSkipped(next: GoalNextStudy): GoalNextStudy {
  const [first, ...others] = next.block.stops;

  return first
    ? { ...next, block: { ...next.block, stops: [{ ...first, status: "skipped" }, ...others] } }
    : next;
}

function getShown(state: string): GoalNextStudy | null {
  const next = readSet(FIXTURE_BY_STATE[state] ?? "mid-block-review-later");
  return next && state === "skipped" ? withSkipped(next) : next;
}

export function SetSpecimen({ state }: { state: string }) {
  const next = getShown(state);

  if (!next) {
    return null;
  }

  return (
    <LearnProvider adapters={ADAPTERS}>
      <SpecimenPage>
        {next.stage && <TodayPathStage next={next} stage={next.stage} />}
        {next.mistakes && (
          <StopRows>
            <StopRow
              current={next.mistakes.key === next.nextKey ? "tile" : undefined}
              open={{ start: succeed }}
              stop={next.mistakes}
            />
          </StopRows>
        )}
        {next.returning && <ReturningRow open={{ start: succeed }} stop={next.returning} />}

        <section className="flex flex-col gap-3">
          {next.block.title && <PageSectionTitle>{next.block.title}</PageSectionTitle>}
          <StopRows>
            {getSetRows(next).map((stop) => (
              <StopRow
                current={stop.key === next.nextKey ? "tile" : undefined}
                key={stop.key}
                open={stop.status === "later" ? undefined : { start: succeed }}
                stop={stop}
              />
            ))}
            {next.following && <FollowingSetRow following={next.following} />}
          </StopRows>
        </section>

        <ListGroup>
          <MissionsRow buddy={BUDDY} links={LINKS} missions={TODAY_MISSIONS} />
          <WeekDaysRow days={TODAY_WEEK.days} today={TODAY_WEEK.today}>
            {null}
          </WeekDaysRow>
        </ListGroup>
      </SpecimenPage>
    </LearnProvider>
  );
}
