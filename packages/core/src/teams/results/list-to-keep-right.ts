import "server-only";
import { asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readToday } from "../people/_utils/read-today";

export const listToKeepRight = defineTeamsRead({
  input: z.strictObject({}),
  name: "listToKeepRight",
  needs: "works",
  output: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  reach: "company",
  run: async ({ actor: { personId }, db: client, now }) => {
    const { today } = await readToday(client, now);

    return client.query.teamsTrainings.findMany({
      columns: { id: true, title: true },
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { askKeeperOn: { lte: today }, keeperId: personId, state: "ready" },
    });
  },
  tool: false,
});
