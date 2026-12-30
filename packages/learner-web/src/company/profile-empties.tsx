import { buttonVariants } from "@zoonk/ui/components/button";
import { BookOpenIcon, BriefcaseIcon, PackageIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { OWN_PAGE_PATH } from "../people/person-href";
import { ProfileEmpty } from "../profile/profile-empty";

/** Main serves it from another route, so it isn't one of the app's own to check. */
const OWN_PAGE: string = OWN_PAGE_PATH;

export function NoLessons() {
  const t = useExtracted();

  return (
    <ProfileEmpty
      icon={BookOpenIcon}
      title={t({
        description: "On the page of a company or a product nobody has made a lesson about yet.",
        message: "No lessons yet",
      })}
    />
  );
}

/**
 * `name` is the company or the product someone can follow to hear of the first one, unless there's
 * something to open now: `action`, the jobs of the company that makes the product.
 */
export function NoJobs({ action, name }: { action?: React.ReactNode; name: string }) {
  const t = useExtracted();

  return (
    <ProfileEmpty action={action} icon={BriefcaseIcon} title={t("No jobs here yet")}>
      {!action &&
        t({
          description:
            "Under “No jobs here yet”, on the page of a company or a product, which has a Follow button. {name} is its name.",
          message: "Follow {name} to hear about the next one.",
          values: { name },
        })}
    </ProfileEmpty>
  );
}

export function NoUpdates({ name }: { name: string }) {
  const t = useExtracted();

  return (
    <ProfileEmpty
      icon={SparklesIcon}
      title={t({
        description: "On a product's page, when its maker hasn't released anything we know of.",
        message: "Nothing new yet",
      })}
    >
      {t({
        description:
          "Under “Nothing new yet”, on the page of a product, which has a Follow button. {name} is its name.",
        message: "Follow {name} to hear what comes out next.",
        values: { name },
      })}
    </ProfileEmpty>
  );
}

export function NoProducts() {
  const t = useExtracted();

  return (
    <ProfileEmpty
      icon={PackageIcon}
      title={t({
        description: "On a company's page, when it hasn't added anything it makes.",
        message: "No products yet",
      })}
    />
  );
}

export function NoPeople({
  isClaimed,
  name,
  product,
}: {
  isClaimed: boolean;
  name: string;
  /** On the page of one of its products, which names whoever says they use it. */
  product?: string;
}) {
  const t = useExtracted();

  return (
    <ProfileEmpty
      action={
        // Somebody who works there says so on their own page, which asks a guest to sign in first.
        !isClaimed &&
        !product && (
          <Link className={buttonVariants({ variant: "outline" })} href={OWN_PAGE}>
            {t({
              description:
                "Under “People at Acme show up once they add it to their page.”, to somebody who works there: opens the reader's own page.",
              message: "Add it to your page",
            })}
          </Link>
        )
      }
      icon={UsersIcon}
      title={t({
        description: "Where the people who work at a company will be, while there are none.",
        message: "Nobody here yet",
      })}
    >
      {product &&
        t({
          description:
            "Under “Nobody here yet”, on a product's page. {product} is its name, and “Interests” the part of somebody's page it goes in.",
          message: "People who use {product} show up once they add it to their page.",
          values: { product },
        })}
      {!product &&
        (isClaimed
          ? t({
              description:
                "Under “Nobody here yet”, on a company's page. {name} is the company's name.",
              message: "People at {name} show up once they prove they work here.",
              values: { name },
            })
          : t({
              description: "Under “Nobody here yet”, on the page of a company nobody runs yet.",
              message: "People at {name} show up once they add it to their page.",
              values: { name },
            }))}
    </ProfileEmpty>
  );
}
