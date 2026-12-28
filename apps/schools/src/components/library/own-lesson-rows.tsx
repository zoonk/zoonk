import { getOwnLessonPath } from "@/lib/school-paths";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { FileUpIcon, PencilLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The two ways a teacher has a lesson of their own written: a topic they type, or a file they bring. */
export function OwnLessonRows({ classId }: { classId?: string }) {
  const t = useExtracted();

  return (
    <>
      <ListRowLink href={getOwnLessonPath({ classId, from: "topic" })}>
        <ListRowIcon>
          <PencilLineIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("A lesson on a topic you type")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
      <ListRowLink href={getOwnLessonPath({ classId })}>
        <ListRowIcon>
          <FileUpIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("A lesson from your own file")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </>
  );
}
