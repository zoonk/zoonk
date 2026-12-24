import { WhatTheySee } from "@/components/settings/what-they-see";
import { getExtracted } from "next-intl/server";
import { TeamChildPage } from "./team-frame";
import { FINCH_HOME, NINA } from "./team-people";

/** What a person reads before their first course, drawn by the app from its one list. */
export async function WhoSeesWhat() {
  const t = await getExtracted("teamDemo");

  return (
    <TeamChildPage at="today" back={t("Today")} person={NINA} title={t("Who sees what")}>
      <WhatTheySee companyName={FINCH_HOME.name} line={null} />
    </TeamChildPage>
  );
}
