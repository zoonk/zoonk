import { WhatTheySee } from "@/components/settings/what-they-see";
import { getExtracted } from "next-intl/server";
import { TeamChildPage } from "./team-frame";
import { FINCH_HOME, NINA } from "./team-people";

export async function WhoSeesWhat() {
  const t = await getExtracted("teamDemo");

  return (
    <TeamChildPage at="today" back={t("Today")} person={NINA} title={t("Who sees what")}>
      <WhatTheySee company={{ ...FINCH_HOME, logo: null }} line={null} />
    </TeamChildPage>
  );
}
