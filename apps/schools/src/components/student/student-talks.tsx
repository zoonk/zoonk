import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { TalkList } from "../messages/talk-list";

/** What whoever is reading already wrote with this student's family. */
export async function StudentTalks({ personId }: { personId: string }) {
  const [t, talks, mine] = await Promise.all([getExtracted(), getTalks(), getMySchools()]);

  const own =
    talks.status === "ready"
      ? talks.data.filter(({ childIds }) => childIds.includes(personId))
      : [];

  return own.length === 0 ? null : (
    <PageSection>
      <PageSectionTitle>{t("Messages")}</PageSectionTitle>
      <TalkList schools={mine?.schools ?? []} talks={own} />
    </PageSection>
  );
}
