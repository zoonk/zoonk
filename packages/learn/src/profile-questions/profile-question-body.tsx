"use client";

import { type BodyProps } from "./profile-body-parts";
import { ChipBody, SingleChoiceBody, StudiesBody, WorkBody } from "./profile-chip-bodies";
import { type ProfileQuestionPlace } from "./profile-draft";
import { ConditionsBody, SupportBody } from "./profile-row-bodies";

export function ProfileQuestionBody({
  from,
  jobPrefill = null,
  label,
  ...props
}: BodyProps & {
  /** Onboarding declines through its Skip button, so no body there draws a row that declines. */
  from: ProfileQuestionPlace;
  /** The goal's current role, prefilled into the job field. */
  jobPrefill?: string | null;
  /** Names the answer area for screen readers: the screen's title. */
  label: string;
}) {
  const declineAsSkip = from === "onboarding";

  switch (props.question.id) {
    case "work":
      return (
        <WorkBody {...props} declineAsSkip={declineAsSkip} jobPrefill={jobPrefill} label={label} />
      );
    case "studies":
      return <StudiesBody {...props} label={label} />;
    case "conditions":
      return <ConditionsBody {...props} label={label} />;
    case "learningSupport":
      return <SupportBody {...props} label={label} />;
    case "addressForm":
      return <SingleChoiceBody {...props} declineAsSkip={declineAsSkip} label={label} />;
    case "tools":
    case "watch":
    case "listen":
    case "play":
    case "read":
    case "activities":
      return <ChipBody {...props} chip={props.question.id} label={label} />;
    default:
      return props.question.id satisfies never;
  }
}
