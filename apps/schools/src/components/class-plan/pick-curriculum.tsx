import { hasCurriculumToPick } from "@/components/grading/read-grading";
import { canChangeRules } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { getExtracted } from "next-intl/server";
import { Door } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** For a subject that follows none, whoever keeps the school's rules can give it a year of topics. */
export async function PickCurriculum({
  isMain,
  schoolId,
}: {
  /** Nothing else on the page is for whoever opened it. */
  isMain: boolean;
  schoolId: string;
}) {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  if (!current || !canChangeRules(current.areas)) {
    return null;
  }

  const hasOfficial = await hasCurriculumToPick(schoolId);

  const title = hasOfficial
    ? t({
        description: "Opens the page where a school picks the curriculum of its subjects.",
        message: "Pick a curriculum",
      })
    : t("Bring your own curriculum");

  const href = hasOfficial ? "/settings/grading/curriculum" : "/settings/grading/bring";

  return isMain ? (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={href} size="lg">
            {hasOfficial
              ? t({
                  description: "[button] Chooses the curriculum of a subject.",
                  message: "Pick it",
                })
              : t({
                  description:
                    "On a button. Opens where a school adds its own curriculum from a file.",
                  message: "Add it",
                })}
          </EnterLink>
        }
        picture={getKindPicture("library")}
        title={title}
      />
    </CoverShelf>
  ) : (
    <PictureCards>
      <Door kind="library" open={{ href }} title={title} />
    </PictureCards>
  );
}
