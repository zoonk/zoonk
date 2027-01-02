import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import {
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { getExtracted } from "next-intl/server";
import { Need } from "../app/need";
import { KindPicture } from "../look/picture";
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

  const { contract, ends } = answer.data;
  const isLate = contract?.payments.some(({ state }) => state === "late");

  return (
    <SettingLink isFirst={isFirst} setting="contract">
      <KindPicture kind="bill" className="size-8 self-center" />
      <ListRowContent>
        <ListRowTitle>
          {t({ description: "[billing] The plan a school pays for.", message: "Plan" })}
        </ListRowTitle>
        {ends && <ListRowDescription>{t("Your plan ended")}</ListRowDescription>}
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
