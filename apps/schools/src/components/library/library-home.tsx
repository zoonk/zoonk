import { OTHER_SUBJECTS_PATH, OWN_LIBRARY_PATH, getSubjectShelfPath } from "@/lib/library-paths";
import { getItemPath, getQuestionShelfPath } from "@/lib/school-paths";
import { type NextForClass } from "@zoonk/core/schools/library/get-library";
import { type LibrarySubject } from "@zoonk/core/schools/library/get-subject-shelf";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { getSubjectPicture } from "../look/kind-stickers";

/** One row on a computer. Every class's next is on its own Plan. */
const MOST_NEXT = 4;
/** For whoever teaches none, the first of the place's, and then the rest behind one door. */
const FIRST_SUBJECTS = 5;

/** Classes that need the same topic next are one card. */
function groupNext(next: readonly NextForClass[]) {
  return [...Map.groupBy(next, ({ item }) => item.id).values()]
    .flatMap((same) => (same[0] ? [{ first: same[0], same }] : []))
    .slice(0, MOST_NEXT);
}

function NextCards({
  languages,
  next,
}: {
  languages: readonly string[];
  next: readonly NextForClass[];
}) {
  const t = useExtracted();
  const list = new Intl.Collator(undefined, { numeric: true });

  return (
    <PageSection>
      <PageSectionTitle>{t("Next for your classes")}</PageSectionTitle>
      <PictureCards>
        {groupNext(next).map(({ first: { item, track }, same }) => (
          <PictureCard
            key={item.id}
            open={{
              href: getItemPath({
                itemId: item.id,
                subjectId: same.length === 1 ? track.classSubjectId : null,
              }),
            }}
            picture={item.picture ?? getSubjectPicture({ languages, subjectKey: track.subjectKey })}
            state={item.isWritten ? "ready" : "waiting"}
            title={item.title}
          >
            {same
              .map((one) => one.track.className)
              .toSorted(list.compare)
              .join(" · ")}
          </PictureCard>
        ))}
      </PictureCards>
    </PageSection>
  );
}

/** Before anything is typed: what each class needs next, and a door to everything there is. */
export function LibraryHome({
  hasOwn,
  hasQuestions,
  hasTraining,
  languages,
  next,
  subjects,
}: {
  /** They plan or make something. */
  hasOwn: boolean;
  hasQuestions: boolean;
  hasTraining: boolean;
  /** The school's. */
  languages: readonly string[];
  next: readonly NextForClass[];
  subjects: readonly LibrarySubject[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const mine = subjects.filter(({ isMine }) => isMine);
  const shown = mine.length > 0 ? mine : subjects.slice(0, FIRST_SUBJECTS);

  return (
    <>
      {next.length > 0 && <NextCards languages={languages} next={next} />}
      <PageSection>
        {next.length > 0 && (
          <PageSectionTitle>
            {t({
              description: "[heading] Everything in a teacher's library.",
              message: "Everything",
            })}
          </PageSectionTitle>
        )}
        <Doors>
          {shown.map(({ key, name }) => (
            <Door
              key={key}
              open={{ href: getSubjectShelfPath({ subjectKey: key }) }}
              picture={getSubjectPicture({ languages, subjectKey: key })}
              title={readName({ language: locale, languages: [...languages], name })}
            />
          ))}
          {subjects.length > shown.length && (
            <Door kind="library" open={{ href: OTHER_SUBJECTS_PATH }} title={t("Other subjects")} />
          )}
          {hasOwn && (
            <Door
              kind="theirWork"
              open={{ href: OWN_LIBRARY_PATH }}
              title={t({ description: "What a teacher planned or made.", message: "Yours" })}
            />
          )}
          {hasQuestions && (
            <Door
              kind="test"
              open={{ href: getQuestionShelfPath() }}
              title={t({
                description: "[question-label] The questions there are for a test.",
                message: "Questions",
              })}
            />
          )}
          {hasTraining && (
            <Door
              kind="training"
              open={{ href: "/library/training" }}
              title={t({
                description: "Courses teachers take for themselves.",
                message: "For you",
              })}
            />
          )}
        </Doors>
      </PageSection>
    </>
  );
}
