import { type TransactionClient, type User, tables } from "../index";

const CREDENTIAL_PROVIDER_ID = "credential";
const TEST_PASSWORD = "password123";

export async function seedAccounts(
  db: TransactionClient,
  users: Readonly<Record<string, Pick<User, "id">>>,
): Promise<void> {
  const accountData = Object.values(users).map((user) => ({
    accountId: user.id,
    password: TEST_PASSWORD,
    providerId: CREDENTIAL_PROVIDER_ID,
    userId: user.id,
  }));

  if (accountData.length > 0) {
    await db.insert(tables.accounts).values(accountData).onConflictDoNothing();
  }
}
