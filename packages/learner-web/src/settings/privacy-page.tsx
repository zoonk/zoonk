import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Page } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import {
  USAGE_DATA_COOKIE,
  getUsageDataChoice,
  parseUsageDataCookie,
  resolveUsageDataSharing,
} from "@zoonk/utils/usage-data";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { SectionPageHeader } from "../components/learn/section-page";
import { UsageDataRow } from "./usage-data-row";

export async function getPrivacyMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("Your usage data, a copy of your data, and deleting your account."),
    robots: { follow: false, index: false },
    title: t({
      description:
        "[privacy-settings] The page inside Settings for usage data, a copy of the learner's data and deleting the account; not the privacy policy.",
      id: "settingsPrivacy",
      message: "Privacy",
    }),
  };
}

/** Off until the visitor says yes where the law needs one, as `AppAnalytics` decides. */
async function readShareUsageData(): Promise<boolean> {
  const language = await lang();

  const [cookieStore, requestHeaders, profile] = await Promise.all([
    cookies(),
    headers(),
    getLearningProfile(language),
  ]);

  const browser = parseUsageDataCookie(cookieStore.get(USAGE_DATA_COOKIE)?.value);

  const share = resolveUsageDataSharing({
    choice: getUsageDataChoice({ account: profile?.shareUsageData ?? null, browser }),
    country: getRequestCountry(requestHeaders),
  });

  return share ?? false;
}

/** A visitor's browser keeps their choice, so the switch is theirs too. */
async function PrivacyContent({ accountData }: { accountData?: React.ReactNode }) {
  const share = await readShareUsageData();

  return (
    <>
      <ListGroup>
        <UsageDataRow share={share} />
      </ListGroup>

      {accountData}
    </>
  );
}

function PrivacySkeleton() {
  return <Skeleton className="h-15 rounded-lg" />;
}

/** `accountData` is what an account can do with its data, where the app serves the whole account. */
export async function PrivacyPage({ accountData }: { accountData?: React.ReactNode }) {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader
        title={t({
          description:
            "[privacy-settings] The page inside Settings for usage data, a copy of the learner's data and deleting the account; not the privacy policy.",
          id: "settingsPrivacy",
          message: "Privacy",
        })}
      />

      <Suspense fallback={<PrivacySkeleton />}>
        <PrivacyContent accountData={accountData} />
      </Suspense>
    </Page>
  );
}
