import { getCompanyPath } from "@/lib/company-paths";
import { getThingPath } from "@/lib/send-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/send">;

async function ToThing({ params, searchParams }: Props) {
  const [{ company }, { situation, training }, locale] = await Promise.all([
    params,
    searchParams,
    getAppLocale(),
  ]);

  const getPath = () => {
    if (isUuid(training)) {
      return getThingPath({ kind: "training", trainingId: training });
    }

    return isUuid(situation) ? getThingPath({ kind: "situation", situationId: situation }) : "";
  };

  return permanentRedirect({ href: getCompanyPath(company, getPath()), locale });
}

/** What was sent to a group chat is given on its own page, with names and emails or a link. */
export default function SendPage(props: Props) {
  return (
    <Suspense>
      <ToThing {...props} />
    </Suspense>
  );
}
