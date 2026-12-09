import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { withLanguageAim } from "../../language/aims/language-aims";
import { readLanguageFocus } from "../../language/aims/language-focus";
import { type PlanState } from "../path/plan-state";
import { type PlanContext } from "./plan-context";

/** The aim lives in the goal's details, where the language level pages read it too. */
function getAimDetails({ details, state }: { details: JsonObject; state: PlanState }) {
  const { aim } = state.goal;
  return aim === undefined ? null : withLanguageAim({ aim, details });
}

function getFocusDetails({ details, state }: { details: JsonObject; state: PlanState }) {
  const focus = state.goal.languageFocus;

  if (!focus || readLanguageFocus(details) === focus) {
    return null;
  }

  return { ...details, languageFocus: focus };
}

export function getLanguageDetails({
  goal,
  state,
}: {
  goal: PlanContext["goal"];
  state: PlanState;
}) {
  if (goal.kind !== "language") {
    return null;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const aimed = getAimDetails({ details, state });
  return getFocusDetails({ details: aimed ?? details, state }) ?? aimed;
}
