import "server-only";
import { prisma } from "@zoonk/db";
import { staffRead } from "./read";

export function getStaffMe() {
  return staffRead({
    call: { verb: "me" },
    run: async ({ userId }) => {
      const user = await prisma.orm.public.User.where({ id: userId })
        .select("email", "id", "name", "role")
        .firstOrThrow();

      return { data: { user }, rows: 1 };
    },
  });
}
