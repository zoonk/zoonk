import { readName } from "@zoonk/core/schools/places/read-name";
import { getShownWriting } from "@zoonk/core/schools/writing/get-writing";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { WorkFiles, WorkTiles } from "../work/work-files";
import { ReadAloudButton } from "./read-aloud-button";

/** The page a child wrote and what they can do now, in plain words, once their teacher showed it. */
export async function ShownPage({ personId }: { personId: string }) {
  const [t, locale, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getShownWriting({ personId }),
  ]);

  if (answer.status !== "ready" || !answer.data) {
    return null;
  }

  const { about, photo } = answer.data;
  const words = readName({ language: locale, languages: [], name: about });

  return (
    <PageSection className="gap-4">
      <PageSectionTitle>
        {t({ description: "Over how one child has learned to write so far.", message: "Writing" })}
      </PageSectionTitle>
      {photo && (
        <WorkTiles>
          <WorkFiles files={[{ kind: "photo", name: photo.name }]} workId={photo.workId} />
        </WorkTiles>
      )}
      <div className="flex items-start justify-between gap-4">
        <p className="text-lg leading-snug text-pretty">{words}</p>
        <ReadAloudButton language={locale} lines={[words]} />
      </div>
    </PageSection>
  );
}
