import { type TownSchool } from "@zoonk/core/schools/town/get-town";
import { useExtracted } from "next-intl";

/** The one thing a school needs its town's office for now, the one that holds back the others first. Null for none. */
export function useSchoolNeed() {
  const t = useExtracted();

  return ({
    now,
    school: { id, lateAt, start, testToGive },
    uninvitedIds,
  }: {
    now: number;
    school: TownSchool;
    uninvitedIds: readonly string[];
  }): string | null => {
    if (uninvitedIds.includes(id)) {
      return t({
        description: "A school whose town never invited who runs it.",
        message: "No principal yet",
      });
    }

    if (start === "nobodyIn") {
      return t({
        description: "[school-need] Nobody who works at this school ever signed in.",
        message: "Nobody signed in yet",
      });
    }

    if (start === "noStudents") {
      return t({
        description: "[school-need] A school that brought no list of its students yet.",
        message: "No students yet",
      });
    }

    if (lateAt !== null && Date.parse(lateAt) <= now) {
      return t("Attendance not taken");
    }

    return (
      testToGive &&
      t({
        description:
          "[school-need] None of a school's classes began a test its town gave them. The title is the town's own.",
        message: "Hasn’t given “{title}”",
        values: { title: testToGive },
      })
    );
  };
}
