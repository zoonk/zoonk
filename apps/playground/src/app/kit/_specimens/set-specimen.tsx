"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { SetMeter } from "@zoonk/learn/_components/set-meter";
import { FollowingSetRow, StopRow, StopRows } from "@zoonk/learn/_components/stop-row";
import { WeekDaysRow } from "@zoonk/learn/_components/week-days-row";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { MissionsRow } from "@zoonk/learn/missions/missions-row";
import { type GoalNextStudy, getSetRows } from "@zoonk/learn/session/set-stops";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";
import { TODAY_MISSIONS, TODAY_WEEK, readSet } from "./next-fixtures";
import { SpecimenPage } from "./specimen-page";

const succeed = () => Promise.resolve(true);
const fail = () => Promise.resolve(false);

const FIXTURE_BY_STATE: Readonly<Record<string, string>> = {
  active: "lesson-under-way",
  call: "call-closes-the-unit",
  first: "first-block",
  mid: "mid-block-review-later",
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

/** Every row but the next can be pressed; "Free lessons used" refuses, to show a press that fails. */
export function SetSpecimen({ state }: { state: string }) {
  const next = getShown(state);

  if (!next) {
    return null;
  }

  const capped = state === "capped";

  return (
    <LearnProvider adapters={ADAPTERS}>
      <SpecimenPage>
        <section className="flex flex-col">
          {next.block.title && <PageSectionTitle>{next.block.title}</PageSectionTitle>}
          <SetMeter className="mt-2.5 mb-3" next={next} />
          <StopRows>
            {getSetRows(next).map((stop) => (
              <StopRow
                current={stop.key === next.nextKey ? "tile" : undefined}
                key={stop.key}
                locked={capped && stop.kind === "lesson" && stop.status === "todo"}
                open={stop.status === "later" ? undefined : { start: capped ? fail : succeed }}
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
