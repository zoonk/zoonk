import { hasCurriculumToPick } from "@/components/grading/read-grading";
import { canChangeRules } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getExtracted } from "next-intl/server";
import { Door, Doors } from "../look/doors";

/** For a subject that follows none, whoever keeps the school's rules can give it a year of topics. */
export async function PickCurriculum({ schoolId }: { schoolId: string }) {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  if (!current || !canChangeRules(current.areas)) {
    return null;
  }

  const hasOfficial = await hasCurriculumToPick(schoolId);

  return (
    <Doors>
      <Door
        kind="library"
        open={{ href: hasOfficial ? "/settings/grading/curriculum" : "/settings/grading/bring" }}
        title={
          hasOfficial
            ? t({
                description: "Opens the page where a school picks the curriculum of its subjects.",
                message: "Pick a curriculum",
              })
            : t("Bring your own curriculum")
        }
      />
    </Doors>
  );
}
