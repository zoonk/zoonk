import { type TeamsActor, holdsNeed } from "../../access/teams-actor";
import { refuse } from "../../access/teams-answer";

/** Whoever only leads a team says nothing of their own record: somebody who runs the company does. */
export function refuseThemselves(actor: TeamsActor, personIds: readonly string[]): void {
  if (personIds.includes(actor.personId) && !holdsNeed(actor, "runs")) {
    refuse("notYourself");
  }
}
