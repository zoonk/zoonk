import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { useExtracted } from "next-intl";

export function HomeLink() {
  const t = useExtracted();

  return (
    <Link className="st-home" href="/">
      <span className="st-logo">
        <SiteLogo />
      </span>
      <span>
        <span className="sr-only">{`${BRAND_NAME} `}</span>
        {t({
          description:
            "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for teams”, our service for training a company's people.",
          message: "for teams",
        })}
      </span>
    </Link>
  );
}
