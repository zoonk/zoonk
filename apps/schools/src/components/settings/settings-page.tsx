import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

/** One of the settings, whose way back is the list of them. */
export async function SettingsPage({
  back,
  wide = false,
  ...page
}: Omit<React.ComponentProps<typeof PlaceChildPage>, "back" | "measure"> & {
  /** For a page opened from another setting. */
  back?: { href: string; label: string };
  wide?: boolean;
}) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={back ?? { href: "/settings", label: t("Settings") }}
      measure={wide ? undefined : "column"}
      {...page}
    />
  );
}
