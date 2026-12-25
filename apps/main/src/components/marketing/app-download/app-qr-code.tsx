import { QrCode } from "@zoonk/ui/components/qr-code";
import { cn } from "@zoonk/ui/lib/utils";
import { SITE_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** Opens the download page on the phone that scans it, which shows that phone's own store. */
export async function AppQrCode({ className }: { className?: string }) {
  const t = await getExtracted();

  return (
    <QrCode
      className={cn("bg-white", className)}
      label={t("Scan with your phone to get the app")}
      url={`${SITE_URL}/download`}
    />
  );
}
