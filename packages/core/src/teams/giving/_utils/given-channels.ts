import { type PeopleDb } from "../../access/company-db";
import { type GivenThing } from "./give-contract";

export async function readChannels(client: PeopleDb, what: GivenThing) {
  if (what.kind === "situation") {
    const situation = await client.query.teamsSituations.findFirst({
      where: { id: what.situationId },
    });

    return situation?.channels ?? null;
  }

  if (what.kind === "training") {
    const training = await client.query.teamsTrainings.findFirst({
      where: { id: what.trainingId },
      with: { situation: { columns: { channels: true } } },
    });

    return training?.situation?.channels ?? null;
  }

  return null;
}

export function pickChannel({ isByChat, isByPhone }: { isByChat: boolean; isByPhone: boolean }) {
  if (isByPhone) {
    return "phone" as const;
  }

  return isByChat ? ("chat" as const) : null;
}
