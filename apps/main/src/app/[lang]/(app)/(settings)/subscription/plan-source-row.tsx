import {
  LIST_ROW_CLASS,
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type SubscriptionProvider } from "@zoonk/utils/subscription";
import { APPLE_SUBSCRIPTIONS_URL, GOOGLE_PLAY_SUBSCRIPTIONS_URL } from "@zoonk/utils/url";
import { CreditCardIcon, ExternalLinkIcon, GiftIcon, MailIcon, SmartphoneIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

function SourceRowParts({
  icon,
  status,
  title,
  trailing,
}: {
  icon: React.ReactNode;
  status?: React.ReactNode;
  title: string;
  trailing?: React.ReactNode;
}) {
  return (
    <>
      <ListRowLeading>{icon}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
          {status}
        </ListRowContent>
        {trailing && (
          <ListRowTrailing className="text-foreground font-sans">{trailing}</ListRowTrailing>
        )}
      </ListRowBody>
    </>
  );
}

/** Plus bought in a store: the row opens the store, where it's managed. */
async function StoreRow({ provider }: { provider: "apple" | "google" }) {
  const t = await getExtracted();

  const title =
    provider === "apple"
      ? t({
          description:
            "On the subscription page, labels Plus bought in the App Store, where it's managed.",
          message: "Through the App Store",
        })
      : t({
          description:
            "On the subscription page, labels Plus bought in Google Play, where it's managed.",
          message: "Through Google Play",
        });

  return (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={provider === "apple" ? APPLE_SUBSCRIPTIONS_URL : GOOGLE_PLAY_SUBSCRIPTIONS_URL}
      rel="noopener noreferrer"
      target="_blank"
    >
      <SourceRowParts
        icon={<SmartphoneIcon aria-hidden="true" />}
        title={title}
        trailing={<ExternalLinkIcon aria-hidden="true" className="text-muted-foreground size-4" />}
      />
    </a>
  );
}

/** Plus Zoonk added: nobody pays for it, so changing it is a message to us. */
async function AddedByZoonkRow() {
  const t = await getExtracted();

  return (
    <div className={LIST_ROW_CLASS}>
      <SourceRowParts
        icon={<GiftIcon aria-hidden="true" />}
        title={t({
          description:
            "On the subscription page, labels Plus that Zoonk added to the learner's account for free.",
          message: "Added by Zoonk",
        })}
        trailing={
          <Link className={buttonVariants({ variant: "outline" })} href="/support">
            <MailIcon aria-hidden="true" data-icon="inline-start" />
            {t("Write to us")}
          </Link>
        }
      />
    </div>
  );
}

/** Plus bought on the website, with its own action, such as Cancel Plus, at the row's end. */
export async function WebsiteRow({
  action,
  status,
}: {
  action: React.ReactNode;
  status?: React.ReactNode;
}) {
  const t = await getExtracted();

  return (
    <div className={LIST_ROW_CLASS}>
      <SourceRowParts
        icon={<CreditCardIcon aria-hidden="true" />}
        status={status}
        title={t({
          description:
            "On the subscription page, labels Plus bought on the Zoonk website, where it's managed.",
          message: "Through the website",
        })}
        trailing={action}
      />
    </div>
  );
}

/** Where a store or Zoonk-managed Plus came from; web plan controls can't change it. */
export function ManagedSourceRow({
  provider,
}: {
  provider: Exclude<SubscriptionProvider, "stripe">;
}) {
  if (provider === "apple" || provider === "google") {
    return <StoreRow provider={provider} />;
  }

  return <AddedByZoonkRow />;
}
