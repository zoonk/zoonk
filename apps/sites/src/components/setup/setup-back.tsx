import { Link } from "@zoonk/learner-web/i18n/navigation";
import { BackLink } from "@zoonk/ui/components/page-top";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";

/** The step before: its page here or, with `https://`, the site they came from, or a function. */
export type BackTo = string | (() => void);

function toLink(to: BackTo) {
  if (typeof to === "function") {
    return <button onClick={to} type="button" />;
  }

  return to.startsWith("https://") ? <DocumentLink href={to} /> : <Link href={to} />;
}

export function SetupBack({ to }: { to: BackTo }) {
  const t = useExtracted();

  return (
    <BackLink aria-label={t("Back")} render={toLink(to)}>
      {t("Back")}
    </BackLink>
  );
}
