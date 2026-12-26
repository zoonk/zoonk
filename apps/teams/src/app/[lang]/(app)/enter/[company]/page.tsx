import { SignInGate } from "@/components/app/sign-in-gate";
import { ListedAt } from "@/components/company/already-open";
import { StepPage } from "@/components/steps/step-page";
import { NEXT_PARAM, getLeftPath, getPathNext, getWaitingPath } from "@/lib/company-paths";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { findDoor } from "@zoonk/core/teams/joining/find-door";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/enter/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Welcome") };
}

/** Opening it lets nobody in, since a link is opened by mail scanners too. The press does. */
async function Door({ params, searchParams }: Props) {
  const [{ company: address }, query, locale, mine] = await Promise.all([
    params,
    searchParams,
    getAppLocale(),
    getMyCompanies(),
  ]);

  if (!mine) {
    return <SignInGate />;
  }

  const next = getPathNext(address, query[NEXT_PARAM]);

  if (mine.companies.some((company) => company.address === address)) {
    return redirect({ href: next, locale });
  }

  const door = await findDoor(address);

  if (!door) {
    notFound();
  }

  if (door.status === "left") {
    return redirect({ href: getLeftPath(address), locale });
  }

  return door.status === "waits" ? (
    redirect({ href: getWaitingPath(door.companyId), locale })
  ) : (
    <ListedAt companies={[door.company]} next={next} />
  );
}

export default function DoorPage(props: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Door {...props} />
    </Suspense>
  );
}
