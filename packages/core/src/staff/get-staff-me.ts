import "server-only";
import { db, foundRow } from "@zoonk/db";
import { staffRead } from "./read";

export function getStaffMe() {
  return staffRead({
    call: { verb: "me" },
    run: async ({ userId }) => {
      const user = foundRow(
        await db.query.users.findFirst({
          columns: { email: true, id: true, name: true, role: true },
          where: { id: userId },
        }),
      );

      return { data: { user }, rows: 1 };
    },
  });
}
