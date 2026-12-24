import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

/** One page for what isn't there and what isn't theirs. */
export default async function NotFound() {
  const t = await getExtracted();

  return (
    <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={t("This page isn’t here")}>
      {null}
    </PlaceChildPage>
  );
}
