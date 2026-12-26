import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type Said } from "./history-entry";

type Kind =
  | "askOwnerToPay"
  | "closeOwnerless"
  | "givePlan"
  | "handOver"
  | "liftAiCeiling"
  | "markClosed"
  | "openAgain"
  | "recordPlanChange"
  | "setAiLimit"
  | "switchUse";

export async function getMoneyWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const t = await getExtracted({ locale, namespace: "history" });

  const uses = {
    calls: { off: t("turned practice by phone off"), on: t("turned practice by phone on") },
    chats: { off: t("turned practice by chat off"), on: t("turned practice by chat on") },
    help: { off: t("turned help in lessons off"), on: t("turned help in lessons on") },
  };

  return {
    askOwnerToPay: () => t("asked the owner to add a card"),
    closeOwnerless: () =>
      t({
        description:
          "In a company's history, after “Zoonk”. Its only owner deleted their account, and nobody else runs it.",
        message: "closed the account, which had no owner anymore",
      }),
    givePlan: () => t("started the plan"),
    handOver: ({ about }) =>
      t({
        description:
          "In a company's history, after “Zoonk”. {name} ran the company, whose last owner deleted their account.",
        message: "made {name} the owner, since the last one left",
        values: { name: about ?? "" },
      }),
    liftAiCeiling: () => t("let AI go on before the first bill is paid"),
    markClosed: () => t("closed the account"),
    openAgain: () => t("opened the account again"),
    recordPlanChange: ({ after }) =>
      after.plan === "canceled" ? t("canceled the plan") : t("kept the plan going"),
    setAiLimit: ({ after }) =>
      after.limitCents === null ? t("took away the limit on AI") : t("changed the limit on AI"),
    switchUse: ({ after }) =>
      Object.entries(uses)
        .flatMap(([use, { off, on }]) =>
          typeof after[use] === "boolean" ? [after[use] ? on : off] : [],
        )
        .join(""),
  };
}
