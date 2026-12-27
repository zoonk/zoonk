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
import { Need } from "../app/need";
import { getLeftOut, getPlanName } from "./plan-words";

/** The plan it has, and what that leaves out: the one place anybody at the school reads it. */
export async function ContractRow({ schoolId }: { schoolId: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getSchoolContract({ schoolId })]);

  if (answer.status !== "ready") {
    return null;
  }

  const { contract, ends, plan } = answer.data;
  const isLate = contract?.payments.some(({ state }) => state === "late");
  const [name, leftOut] = await Promise.all([getPlanName(plan), getLeftOut(plan)]);

  return (
    <ListRowLink href="/settings/contract">
      <ListRowIcon>
        <FileTextIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{t("Plan and billing")}</ListRowTitle>
        <ListRowDescription>
          {ends ? t("Your plan ended") : [name, leftOut].filter(Boolean).join(". ")}
        </ListRowDescription>
        {isLate && (
          <Need>
            {t({
              description: "A payment whose day passed and that hasn't come.",
              message: "Overdue",
            })}
          </Need>
        )}
      </ListRowContent>
    </ListRowLink>
  );
}
