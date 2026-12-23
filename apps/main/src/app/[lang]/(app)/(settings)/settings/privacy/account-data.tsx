import { getSession } from "@zoonk/core/users/get-session";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { DeleteAccountRow } from "./delete-account-row";
import { DeletionPlusNotice } from "./deletion-plus-notice";
import { ExportDataRow } from "./export-data-row";

const YOUR_DATA_ID = "your-data";

/** A copy of the account's data and its deletion, for someone who has an account. */
export async function AccountData() {
  const [t, session] = await Promise.all([getExtracted(), getSession()]);

  if (!session || session.user.isAnonymous) {
    return null;
  }

  return (
    <PageSection aria-labelledby={YOUR_DATA_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={YOUR_DATA_ID}>{t("Your data")}</PageSectionTitle>
      </PageSectionHeader>
      <ListGroup>
        <ExportDataRow />
        <DeleteAccountRow
          plusNotice={
            <Suspense>
              <DeletionPlusNotice />
            </Suspense>
          }
          userId={session.user.id}
        />
      </ListGroup>
    </PageSection>
  );
}
