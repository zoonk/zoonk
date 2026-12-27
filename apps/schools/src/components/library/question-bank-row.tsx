import { getQuestionShelfPath } from "@/lib/school-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ClipboardListIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The library's door to every question there is for a test, by grade and subject. */
export function QuestionBankRow() {
  const t = useExtracted();

  return (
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
  );
}
