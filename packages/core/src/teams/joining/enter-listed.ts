import "server-only";
import { db } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { isClosedOnceSettled } from "../people/keep-owned";
import { enterPlace } from "./_utils/enter-place";
import { findCompaniesThatListed } from "./_utils/find-by-domain";
import { readAccount } from "./_utils/read-account";
import { type Joined, tellChanged, toJoined } from "./ask-to-join";

/** For whoever logs in with an email a company listed, with no link or invitation in hand. */
export async function enterListed({
  address,
  locale,
}: {
  address: string;
  locale: SupportedLocale;
}): Promise<Joined> {
  const account = await readAccount();

  if (!account) {
    return { status: "unauthorized" };
  }

  const companies = await findCompaniesThatListed(db, account);
  const company = companies.find((one) => one.address === address);

  if (!company) {
    return { status: "ended" };
  }

  const { organizationId } = company;

  const joined = await db.transaction(async (tx): Promise<Joined> => {
    if (await isClosedOnceSettled(tx, organizationId)) {
      return { status: "ended" };
    }

    const opened = await enterPlace(tx, { account, locale, now: new Date(), organizationId });
    return opened ? toJoined(tx, { opened, organizationId }) : { status: "ended" };
  });

  tellChanged(organizationId, account);
  return joined;
}
