import { OwnAiSettings } from "@/components/own-ai/own-ai-settings";
import { OWN_AI_PATH } from "@/components/settings/settings-places";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getOwnAi } from "@/lib/my-trainings";
import { runsCompany } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/new/your-ai">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over what a company lets its own AI, such as Claude, do.",
    message: "Your own AI",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

/** For whoever makes courses and has no Settings, where the same is for everybody else. */
async function YourAi({ params }: Pick<Props, "params">) {
  const [t, title, mine] = await Promise.all([
    getExtracted(),
    getTitle(),
    getMyPlace({ params, place: "courses" }),
  ]);

  const { address } = mine;

  if (runsCompany(mine)) {
    redirect({ href: getCompanyPath(address, OWN_AI_PATH), locale: await getAppLocale() });
  }

  const ai = readyOrMissing(await getOwnAi(address));

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(address, "/courses"), label: t("Courses") }}
      measure="column"
      title={title}
    >
      <OwnAiSettings ai={ai} company={address} />
    </PlaceChildPage>
  );
}

export default async function YourAiPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <YourAi params={params} />
    </Suspense>
  );
}
