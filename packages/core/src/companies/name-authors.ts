import "server-only";
import { toNamedPerson } from "../brands/_utils/person-name";
import { nameAccounts } from "../teams/people/name-accounts";
import { type CompanyAuthor } from "./get-company-editor";

type Account = { email: string; id: string; image: string | null; name: string };
type Author = { image: string | null; name: string };

/** What `nameAuthors` needs of an account. */
export const AUTHOR = { columns: { email: true, id: true, image: true, name: true } } as const;

/**
 * Who changed something, by their account's id, as their colleagues read it. Where a company trains its people that's
 * the name on its own list: it never sees their account's name, picture or email, which are their own Zoonk's.
 */
export async function nameAuthors(
  { organizationId, product }: Pick<CompanyAuthor, "organizationId" | "product">,
  authors: readonly (Account | null)[],
): Promise<ReadonlyMap<string | null, Author>> {
  const accounts = authors.filter((account) => account !== null);

  if (product === "brands") {
    return new Map(accounts.map((account) => [account.id, toNamedPerson(account)]));
  }

  const names = await nameAccounts({ organizationId, userIds: accounts.map(({ id }) => id) });
  return new Map([...names].map(([userId, name]) => [userId, { image: null, name }]));
}
