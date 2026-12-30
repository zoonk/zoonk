"use client";

import { useExtracted } from "next-intl";
import { Fragment, useState, useTransition } from "react";
import {
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PlanBuddyProposals } from "../plan/buddy-proposals";
import { usePlanScreen } from "../plan/plan-context";
import { ExamDateValue } from "../plan/plan-exam-date";
import { PlanRebuildNotice } from "../plan/plan-rebuild-notice";
import { PlanSuggestionSlot } from "../plan/plan-suggestion";
import { PlanTestedOutChange } from "../plan/tested-out-change-card";
import { PendingRedos } from "./pending-redos";
import { StageList, StageListEnd, StageListPlace, getPlaceKey } from "./stage-list";
import { StageListFold } from "./stage-list-fold";
import { StageListNote } from "./stage-list-note";
import {
  type StagePlace,
  type StageRow,
  findHere,
  findOpening,
  foldFarPlaces,
  listStagePlaces,
} from "./stage-rows";
import { type StagesLinks } from "./stages-links";
import { useOpensHere } from "./use-opens-here";

/** What the plan asks or tells the learner now, on the line where they are. */
function PlanNotes() {
  return (
    <>
      <PlanRebuildNotice />
      <PlanBuddyProposals />
      <PlanTestedOutChange />
      <PlanSuggestionSlot />
      <PendingRedos />
    </>
  );
}

/** The goal by its flag, and an exam's day, which opens the sheet that sets it. */
function GoalEnd({ isReached, onOpenDate }: { isReached: boolean; onOpenDate: () => void }) {
  const t = useExtracted();
  const { goal, plan } = usePlanScreen();
  const { examDate } = plan;

  const name = (
    <ListRowContent>
      <ListRowTitle>{goal.displayName}</ListRowTitle>
    </ListRowContent>
  );

  if (!examDate) {
    return <StageListEnd isReached={isReached}>{name}</StageListEnd>;
  }

  return (
    <StageListEnd isReached={isReached} onPress={onOpenDate}>
      <ListRowBody>
        {name}
        <ListRowTrailing className="font-sans">
          {examDate.date ? <ExamDateValue examDate={examDate} /> : t("Add exam date")}
        </ListRowTrailing>
      </ListRowBody>
    </StageListEnd>
  );
}

/**
 * Every stage of the plan down one line to the goal's flag, or one subject's. It opens where the
 * learner is, with what the plan asks of them there.
 */
export function StagesPath({
  links,
  onOpenDate,
  stages,
  subject,
}: {
  links: StagesLinks;
  onOpenDate: () => void;
  stages: readonly StageRow[];
  /** Only the stages of this subject; null for them all. */
  subject: string | null;
}) {
  const here = findHere(stages);
  const shown = subject === null ? stages : stages.filter((stage) => stage.subject === subject);
  const places = listStagePlaces({ here, stages: shown });
  const opening = findOpening(places);
  const { far, near } = foldFarPlaces({ opening, places });
  const [showsFar, setShowsFar] = useState(false);
  const [, startShowing] = useTransition();
  const opensAt = useOpensHere<HTMLLIElement>(subject);

  const notes = (
    <StageListNote ref={opensAt} look={opening ? "behind" : null}>
      <PlanNotes />
    </StageListNote>
  );

  const draw = (place: StagePlace) => (
    <Fragment key={getPlaceKey(place)}>
      {place === opening && notes}
      <StageListPlace
        hrefFor={links.place}
        isFirst={place === places[0]}
        place={place}
        showSubject={subject === null}
      />
    </Fragment>
  );

  return (
    <StageList className="pt-2">
      {near.map((place) => draw(place))}

      {far.length > 0 && (
        <StageListFold
          isOpen={showsFar}
          onToggle={() => startShowing(() => setShowsFar((shows) => !shows))}
        />
      )}

      {showsFar && far.map((place) => draw(place))}
      <GoalEnd isReached={here === null} onOpenDate={onOpenDate} />
      {!opening && notes}
    </StageList>
  );
}
