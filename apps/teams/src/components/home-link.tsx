import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteHome } from "@zoonk/ui/components/site-menu";
import { useExtracted } from "next-intl";

export function HomeLink() {
  const t = useExtracted();

  return (
    <SiteHome link={Link}>
      {t({
        description:
          "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for teams”, our service for training a company's people.",
        message: "for teams",
      })}
    </SiteHome>
  );
}
