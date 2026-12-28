import { getQuestionShelfPath } from "@/lib/school-paths";
import { getQuestionShelf } from "@zoonk/core/schools/library/get-question-shelf";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ClipboardListIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The library's door to the questions there are for a test. Nothing while none suits a grade they teach. */
export async function QuestionBankRow({
  school: { id: schoolId, place },
}: {
  school: Pick<MySchool, "id" | "place">;
}) {
  const [t, shelf] = await Promise.all([
    getExtracted(),
    getQuestionShelf({ grade: undefined, place, schoolId, subject: undefined }),
  ]);

  return (
    shelf.status === "ready" &&
    shelf.data.gradeKey !== null && (
      <ListGroup>
        <ListRowLink href={getQuestionShelfPath()}>
          <ListRowIcon>
            <ClipboardListIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Question bank")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}
