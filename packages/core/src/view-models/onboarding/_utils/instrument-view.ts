import "server-only";
import { type InstrumentChoice } from "../../../goals/instrument-choice-contract";
import { listInstrumentChoices, matchInstrument } from "../../../goals/match-instrument";
import { type GoalUnderstandingView, type UnderstoodGoalView } from "../onboarding-contract";

type InstrumentContext = { goal: string; language: string; onboardingId: string };

/** A goal like any other, started on the instrument's course: no exam, country or research. */
function toInstrumentGoalView({
  context: { goal, language, onboardingId },
  instrument,
}: {
  context: InstrumentContext;
  instrument: InstrumentChoice;
}): UnderstoodGoalView {
  return {
    contentCountry: null,
    countryDependent: false,
    cutoff: null,
    draft: {
      details: {
        answered: [],
        onboardingId,
        playsInstrument: instrument.id,
        subject: instrument.name,
      },
      displayName: instrument.name,
      instrument: instrument.id,
      kind: "learn",
      language,
      prompt: goal,
      title: instrument.name,
    },
    examDates: [],
    instrumentChoices: listInstrumentChoices(language),
    job: null,
    languageAim: null,
    regionChoices: [],
    scriptChoices: [],
    subjectIsDiscipline: false,
  };
}

export function toInstrumentView({
  context,
  named,
}: {
  context: InstrumentContext;
  named: string;
}): GoalUnderstandingView {
  const instrument = matchInstrument({ language: context.language, text: named });

  return instrument
    ? { goals: [toInstrumentGoalView({ context, instrument })], status: "goals" }
    : {
        instrument: named,
        instrumentChoices: listInstrumentChoices(context.language),
        status: "instrument",
      };
}
