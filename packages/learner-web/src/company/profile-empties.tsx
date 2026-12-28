import { BriefcaseIcon, PackageIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ProfileEmpty } from "../profile/profile-empty";

/** `name` is the company or the product someone can follow to hear of the first one. */
export function NoJobs({ name }: { name: string }) {
  const t = useExtracted();

  return (
    <ProfileEmpty icon={BriefcaseIcon} title={t("No jobs here yet")}>
      {t({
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

/** `action` is the reader's next step: showing they work there, or claiming a page nobody runs. */
export function NoPeople({
  action,
  isClaimed,
  name,
}: {
  action?: React.ReactNode;
  isClaimed: boolean;
  name: string;
}) {
  const t = useExtracted();

  return (
    <ProfileEmpty
      action={action}
      icon={UsersIcon}
      title={t({
        description: "Where the people who work at a company will be, while there are none.",
        message: "Nobody here yet",
      })}
    >
      {isClaimed
        ? t({
            description:
              "Under “Nobody here yet”, on a company's page or one of its products'. {name} is the company's name.",
            message: "People at {name} show up once they add it to their profile.",
            values: { name },
          })
        : t({
            description: "Under “Nobody here yet”, on the page of a company nobody runs yet.",
            message: "If this is your company, your team can show up here.",
          })}
    </ProfileEmpty>
  );
}
