import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { FileTextIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Need } from "../app/need";
import { getPlanName } from "./plan-words";
import { SettingLink } from "./setting-link";

/** The plan it has. What the other one adds is on its page. */
export async function ContractRow({
  isFirst = false,
  schoolId,
}: {
  isFirst?: boolean;
  schoolId: string;
}) {
  const [t, answer] = await Promise.all([getExtracted(), getSchoolContract({ schoolId })]);

  if (answer.status !== "ready") {
    return null;
  }

  const { contract, ends, plan } = answer.data;
  const isLate = contract?.payments.some(({ state }) => state === "late");
  const name = await getPlanName(plan);

  return (
    <SettingLink isFirst={isFirst} setting="contract">
      <ListRowIcon>
        <FileTextIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{t("Plan and billing")}</ListRowTitle>
        <ListRowDescription>{ends ? t("Your plan ended") : name}</ListRowDescription>
        {isLate && (
          <Need>
            {t({
              description: "A payment whose day passed and that hasn't come.",
              message: "Overdue",
            })}
          </Need>
        )}
      </ListRowContent>
    </SettingLink>
  );
}
