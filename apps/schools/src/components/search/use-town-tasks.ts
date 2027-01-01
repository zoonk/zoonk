import { canAddSchools } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { MailPlusIcon, PlusIcon, SchoolIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type OtherPage } from "./page-task";

/** What a town's office does with its schools. */
export function useTownTasks(areas: SchoolAreas): OtherPage[] {
  const t = useExtracted();

  const pages: OtherPage[] = [
    {
      href: "/schools",
      icon: SchoolIcon,
      id: "schools",
      label: t("Schools"),
      words: t({
        description:
          "[search-words] What people in a town's education office type to find the list of the town's schools. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "our schools, school list, every school, principals",
      }),
    },
    {
      href: "/schools/add",
      icon: PlusIcon,
      id: "add-schools",
      label: t("Add schools"),
      words: t({
        description:
          "[search-words] What people in a town's education office type to add the town's schools. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "add school, new school, bring schools, official list, town schools",
      }),
    },
    {
      href: "/schools/invite",
      icon: MailPlusIcon,
      id: "invite-principals",
      label: t("Who runs each school?"),
      words: t({
        description:
          "[search-words] What people in a town's education office type to invite the principal of each school. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
        message: "invite principal, principals, head teacher, director, invitation, print code",
      }),
    },
  ];

  return canAddSchools(areas) ? pages : [];
}
