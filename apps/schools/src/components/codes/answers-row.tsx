import { getItemPath } from "@/lib/library-paths";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Where a teacher reads the answers. Whoever is in goes to the topic; the page is the same for everyone. */
export function AnswersRow({ itemId }: { itemId: string }) {
  const t = useExtracted();

  const icon = (
    <ListRowIcon>
      <LockIcon />
    </ListRowIcon>
  );

  const name = (
    <ListRowContent>
      <ListRowTitle>{t("Answers")}</ListRowTitle>
    </ListRowContent>
  );

  return (
    <ListGroup className="max-w-[62ch]">
      <span className="signed-in:hidden contents">
        <Link className={LIST_ROW_INTERACTIVE_CLASS} href={NEW_SCHOOL_PATH}>
          {icon}
          <ListRowBody>
            {name}
            <ListRowTrailing>{t("Log in")}</ListRowTrailing>
          </ListRowBody>
        </Link>
      </span>
      <span className="signed-in:contents hidden">
        <Link className={LIST_ROW_INTERACTIVE_CLASS} href={getItemPath({ itemId })}>
          {icon}
          <ListRowBody>{name}</ListRowBody>
        </Link>
      </span>
    </ListGroup>
  );
}
