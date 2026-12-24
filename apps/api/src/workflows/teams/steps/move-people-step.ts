import { movePeople } from "@zoonk/core/teams/joining/move-people";

export async function movePeopleStep(list: {
  listId: string;
  organizationId: string;
}): Promise<{ isDone: boolean }> {
  "use step";
  return movePeople(list);
}
