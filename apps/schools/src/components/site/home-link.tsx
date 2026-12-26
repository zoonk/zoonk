import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteName } from "@zoonk/ui/components/site-name";
import { useExtracted } from "next-intl";

export function HomeLink() {
  const t = useExtracted();

  return (
    <Link className="st-home" href="/">
      <SiteName>
        {t({
          description:
            "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for schools”.",
          message: "for schools",
        })}
      </SiteName>
    </Link>
  );
}
