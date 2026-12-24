import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getItemPath } from "@/lib/school-paths";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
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
        <ListRowLink href={NEW_SCHOOL_PATH}>
          {icon}
          <ListRowBody>
            {name}
            <ListRowTrailing>{t("Log in")}</ListRowTrailing>
          </ListRowBody>
        </ListRowLink>
      </span>
      <span className="signed-in:contents hidden">
        <ListRowLink href={getItemPath({ itemId })}>
          {icon}
          <ListRowBody>{name}</ListRowBody>
        </ListRowLink>
      </span>
    </ListGroup>
  );
}
