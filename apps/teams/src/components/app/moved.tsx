import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Place = { company: string; training?: string };

type Props = { params: Promise<Place>; to: (place: Required<Place>) => string };

async function Go({ params, to }: Props): Promise<React.ReactNode> {
  const [{ company, training = "" }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: to({ company, training }), locale });
}

/** For a page that's part of another one, so an emailed link to it still leads where its job went. */
export function Moved(props: Props) {
  return (
    <Suspense>
      <Go {...props} />
    </Suspense>
  );
}
