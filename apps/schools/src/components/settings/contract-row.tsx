import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { FileTextIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { getPlanName } from "./plan-words";

/** The plan it has. What the other one adds is on its page. */
export async function ContractRow({ schoolId }: { schoolId: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getSchoolContract({ schoolId })]);

  if (answer.status !== "ready") {
    return null;
  }

  const { ends, plan } = answer.data;
  const name = await getPlanName(plan);

  return (
    <ListRowLink href="/settings/contract">
      <ListRowIcon>
        <FileTextIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{t("Plan and billing")}</ListRowTitle>
        <ListRowDescription>{ends ? t("Your plan ended") : name}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}
