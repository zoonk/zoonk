import { Toaster } from "@zoonk/ui/components/toast";
import { getExtracted } from "next-intl/server";

export async function SchoolToaster() {
  const t = await getExtracted();

  return (
    <Toaster
      closeLabel={t("Close")}
      label={t({
        description:
          "What a screen reader calls the place on every page where short messages show, such as “Saved.”",
        message: "Notifications",
      })}
    />
  );
}
