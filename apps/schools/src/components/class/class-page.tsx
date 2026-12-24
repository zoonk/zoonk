import { getAttendancePath, getClassKeysPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ClipboardCheckIcon, KeyRoundIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The top of every page about one class. */
export async function ClassPage({
  children,
  seen: { id, may, name },
}: {
  children: React.ReactNode;
  seen: Pick<SeenClass, "id" | "may" | "name">;
}) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      actions={
        <>
          {may.seeKeys && (
            <LearnLink
              aria-label={t("How students sign in")}
              className={buttonVariants({ size: "icon-bar", variant: "outline" })}
              href={getClassKeysPath(id)}
            >
              <KeyRoundIcon aria-hidden="true" />
            </LearnLink>
          )}
          {may.seeAttendance && (
            <LearnLink
              className={buttonVariants({ size: "bar", variant: "outline" })}
              href={getAttendancePath(id)}
            >
              <ClipboardCheckIcon aria-hidden="true" data-icon="inline-start" />
              {t("Attendance")}
            </LearnLink>
          )}
        </>
      }
      back={{ href: "/today", label: t("Today") }}
      title={name}
    >
      {children}
    </PlaceChildPage>
  );
}
