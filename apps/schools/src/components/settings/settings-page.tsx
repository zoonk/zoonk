import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

type ChildPage = React.ComponentProps<typeof PlaceChildPage>;

/** One of the settings, whose way back is the list of them. Beside the list it needs none. */
export async function SettingsPage({
  back,
  renderAction,
  wide = false,
  ...page
}: Pick<ChildPage, "actions" | "children" | "title"> & {
  /** For a page opened from another setting, which leads back to it at every size. */
  back?: ChildPage["back"];
  /** The setting's own action: in the bar while it's a page, and ending the title's row beside the list. */
  renderAction?: (size: "bar" | "sm") => React.ReactNode;
  wide?: boolean;
}) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      action={renderAction && <div className="hidden lg:contents">{renderAction("sm")}</div>}
      actions={
        renderAction && (
          <div className="contents lg:hidden" data-phone-only="">
            {renderAction("bar")}
          </div>
        )
      }
      back={back ?? { href: "/settings", label: t("Settings") }}
      besideParent={!back}
      measure={wide ? undefined : "column"}
      {...page}
    />
  );
}

/** The blocks of a setting that has more than one, the same distance apart on every page. */
export function SettingsSections({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-9">{children}</div>;
}
