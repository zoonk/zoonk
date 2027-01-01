import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";
import { nameOfficialExams } from "./own-place";
import { Piece } from "./pieces";

type Look = Pick<ComponentProps<typeof IdeaField>, "flip" | "tone">;

/** The exams students sit where this is read. Nothing where we have none. */
export async function ExamIdea(look: Look) {
  const [t, exams] = await Promise.all([getExtracted(), nameOfficialExams()]);

  if (!exams) {
    return null;
  }

  return (
    <IdeaField
      {...look}
      headline={t.rich({
        description:
          "A teacher gives a class a practice test made like the official exam it will sit. <em> marks the part on its own line.",
        message: "Practice the exam. <em>In your own class.</em>",
        values: { em },
      })}
      lead={t({
        description:
          "Under “Practice the exam. In your own class.” {exams} names official exams, such as “SAT or ACT”.",
        message:
          "One tap makes a test like the {exams}, at the exam’s own pace. Then you see what your class still has to learn.",
        values: { exams },
      })}
      scene={
        <Scene height={790} phone={545}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Choosing a test for a class, with the official exam ready to give.",
            })}
            at={[110, 60, 380, 4]}
            cut={650}
            name="exams"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
    />
  );
}

export async function RecordIdea(look: Look) {
  const t = await getExtracted();

  return (
    <IdeaField
      {...look}
      headline={t.rich({
        description:
          "The official record of a class (its attendance, what was taught and the marks) prints already filled in. <em> marks the part on its own line.",
        message: "The paperwork? <em>Already filled in.</em>",
        values: { em },
      })}
      lead={t({
        description:
          "Under “The paperwork? Already filled in.” Use the name schools give the class's official record.",
        message:
          "Attendance, what you taught and the grades go onto the class record your school files. Print it and sign.",
      })}
      scene={
        <Scene height={780} phone={540}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A class record for one month, filled in and ready to print.",
            })}
            at={[110, 60, 380, -4]}
            cut={645}
            name="diary"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
    />
  );
}
