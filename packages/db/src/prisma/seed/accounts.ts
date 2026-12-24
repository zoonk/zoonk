import { type TransactionClient, type User } from "../../index";

const CREDENTIAL_PROVIDER_ID = "credential";
const TEST_PASSWORD = "password123";

export async function seedAccounts(
  prisma: TransactionClient,
  users: Readonly<Record<string, Pick<User, "id">>>,
): Promise<void> {
  const accountData = Object.values(users).map((user) => ({
    accountId: user.id,
    password: TEST_PASSWORD,
    providerId: CREDENTIAL_PROVIDER_ID,
    userId: user.id,
  }));

  await prisma.orm.public.Account.createAndCount(accountData, { onConflict: "skip" });
}
