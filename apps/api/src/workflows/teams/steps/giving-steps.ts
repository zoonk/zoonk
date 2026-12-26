import { giveOneLot, listLotsToGive } from "@zoonk/core/teams/giving/give-to-all";

export async function listLotsToGiveStep(input: Parameters<typeof listLotsToGive>[0]) {
  "use step";
  return listLotsToGive(input);
}

export async function giveOneLotStep(input: Parameters<typeof giveOneLot>[0]) {
  "use step";
  await giveOneLot(input);
}
