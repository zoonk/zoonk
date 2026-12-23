import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { getExtracted } from "next-intl/server";

/** One of the settings, whose way back is the list of them. */
export async function SettingsPage({
  wide = false,
  ...page
}: Omit<React.ComponentProps<typeof DashboardChildPage>, "back" | "measure"> & { wide?: boolean }) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/settings", label: t("Settings") }}
      measure={wide ? undefined : "column"}
      {...page}
    />
  );
}
