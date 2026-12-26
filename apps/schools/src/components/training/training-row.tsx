import { getTraining } from "@zoonk/core/schools/training/get-training";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { GraduationCapIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The library's door to their own courses, once there's one in their language. */
export async function TrainingRow({ schoolId }: { schoolId: string }) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const answer = await getTraining({ language, schoolId });

  if (answer.status !== "ready") {
    return null;
  }

  const { certificates, courses } = answer.data;

  return courses.length + certificates.length > 0 ? (
    <ListGroup>
      <ListRowLink href="/library/training">
        <ListRowIcon>
          <GraduationCapIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description: "Courses teachers take for themselves.",
              message: "Courses for teachers",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
