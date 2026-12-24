import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { CompanyPageStep } from "@zoonk/ui/patterns/company-page/company-page";
import { useExtracted } from "next-intl";

/** What an academy has before its first courses, which are being written now. */
export function MakingSteps({ website }: { website: string }) {
  const t = useExtracted();
  const done = <DoneMark className="size-5" />;

  return (
    <>
      <CompanyPageStep mark={done}>{website}</CompanyPageStep>
      <CompanyPageStep mark={done}>{t("Your products")}</CompanyPageStep>
      <CompanyPageStep current>{t("Your first courses")}</CompanyPageStep>
    </>
  );
}
