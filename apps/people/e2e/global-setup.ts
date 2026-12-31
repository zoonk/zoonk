import { db } from "@zoonk/db";
import { writeSeedCompany } from "@zoonk/db/seed";

/** The invented people, and the company one of them worked at. */
export default async function globalSetup(): Promise<void> {
  await writeSeedCompany(db, { now: new Date() });
}
