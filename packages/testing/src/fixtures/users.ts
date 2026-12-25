import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";

type UserAttrs = { email: string; name: string; role: "user" | "admin"; password: string };

const CREDENTIAL_PROVIDER_ID = "credential";

function userAttrs(attrs?: Partial<UserAttrs>): UserAttrs {
  return {
    email: attrs?.email || `testuser${randomUUID()}@example.test`,
    name: attrs?.name || "Test User",
    password: attrs?.password || "Testuser123!",
    role: attrs?.role || "user",
    ...attrs,
  };
}

export async function userFixture(attrs?: Partial<UserAttrs>) {
  const params = userAttrs(attrs);
  const userId = randomUUID();

  const user = await db
    .insert(tables.users)
    .values({ email: params.email, id: userId, name: params.name, role: params.role })
    .returning()
    .then(foundRow);

  await db
    .insert(tables.accounts)
    .values({
      accountId: userId,
      id: randomUUID(),
      password: params.password,
      providerId: CREDENTIAL_PROVIDER_ID,
      userId,
    });

  return { ...user, password: params.password };
}
