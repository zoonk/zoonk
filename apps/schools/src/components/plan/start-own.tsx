import { readCurrentYearId } from "@/components/grading/read-grading";
import { OwnLessonRows } from "@/components/library/own-lesson-rows";
import { canChangeRules } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getFileClasses } from "@zoonk/core/schools/library/get-library";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getCurricula } from "@zoonk/core/schools/settings/get-settings";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LandmarkIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";

const NONE: Pick<PlanList["uncharted"][number], "subjectName">[] = [];

/** Whether there's a curriculum to pick. In a country nobody prepared there's none, and a school brings its own. */
async function hasCurriculumToPick(schoolId: string): Promise<boolean> {
  const seen = await getCurricula({ yearId: await readCurrentYearId(schoolId) });
  return seen.status === "ready" && seen.data.curricula.length + seen.data.own.length > 0;
}

/** How a subject with no curriculum gets its lessons: from a topic or a file, and a curriculum for whoever may pick one. */
export async function StartOwn({
  classId,
  schoolId,
  subjects = NONE,
}: {
  /** Whose lesson it is, when it's opened from a class. */
  classId?: string;
  schoolId: string;
  /** Named over the rows, where the page has other subjects too. */
  subjects?: Pick<PlanList["uncharted"][number], "subjectName">[];
}) {
  const [t, format, language, current, found] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getAppLocale(),
    getCurrentSchool(),
    getFileClasses({ schoolId }),
  ]);

  // Whoever looks after a class and doesn't teach it has no lesson to start in it.
  const mayWrite =
    found.status === "ready" &&
    found.data.classes.some((one) => classId === undefined || one.classId === classId);

  const mayPick = current !== null && canChangeRules(current.areas);

  const hasOfficial = mayPick && (await hasCurriculumToPick(schoolId));

  const names = subjects.map(({ subjectName: name }) =>
    readName({ language, languages: [], name }),
  );

  if (!mayWrite && !mayPick) {
    return (
      names.length === 0 && (
        <p className="text-muted-foreground text-sm">{t("Nothing planned yet")}</p>
      )
    );
  }

  return (
    <PageSection>
      {names.length > 0 && <PageSectionTitle>{format.list(names)}</PageSectionTitle>}
      <ListGroup>
        {mayWrite && <OwnLessonRows classId={classId} />}
        {mayPick && (
          <ListRowLink
            href={hasOfficial ? "/settings/grading/curriculum" : "/settings/grading/bring"}
          >
            <ListRowIcon>
              <LandmarkIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {hasOfficial
                  ? t({
                      description:
                        "Opens the page where a school picks the curriculum of its subjects.",
                      message: "Pick a curriculum",
                    })
                  : t("Bring your own curriculum")}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
      </ListGroup>
    </PageSection>
  );
}
