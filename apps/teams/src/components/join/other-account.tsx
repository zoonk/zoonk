import { UseAnotherAccount } from "@zoonk/learner-web/components/use-another-account";
import { useExtracted } from "next-intl";
import { DoorPage } from "./door-page";

/** For whoever is logged in with an email this company doesn't open for. */
export function OtherAccount({
  company,
  nextHref,
  signedInAs,
  title,
}: {
  company: React.ComponentProps<typeof DoorPage>["company"];
  /** Where they log in with the right one. */
  nextHref: string;
  signedInAs: string;
  title: string;
}) {
  const t = useExtracted();

  return (
    <DoorPage
      company={company}
      line={t("You’re logged in as {email}.", { email: signedInAs })}
      title={title}
    >
      <UseAnotherAccount loginHref={nextHref} />
    </DoorPage>
  );
}
