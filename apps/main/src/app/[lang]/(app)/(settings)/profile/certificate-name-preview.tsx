import { cn } from "@zoonk/ui/lib/utils";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The certificate, then the fields: one column on a phone, side by side from a tablet. */
export const PROFILE_FORM_CLASS = "grid gap-7 md:grid-cols-2 md:items-center";

export const PREVIEW_FRAME_CLASS = "bg-muted @container flex flex-col gap-3 rounded-xl p-3 sm:p-4";

/**
 * Where the name prints: a certificate's sheet, white in dark mode as the real one is, with the
 * name as it's typed. A screen reader hears the field's own label instead.
 */
export function CertificateNamePreview({ className, name }: { className?: string; name: string }) {
  const t = useExtracted();
  const shown = name.trim();

  return (
    <figure className={cn(PREVIEW_FRAME_CLASS, className)} data-slot="certificate-name-preview">
      <div
        aria-hidden="true"
        className="flex aspect-297/210 w-full flex-col items-center justify-center gap-3 rounded-md bg-white p-[8%] text-center text-black/85 shadow-[0_12px_32px_-16px_oklch(0_0_0/22%)] outline-1 -outline-offset-1 outline-black/7 dark:shadow-none"
      >
        <AwardIcon className="size-6 text-black/40 @xs:size-7" />
        <span
          className={cn(
            "line-clamp-2 max-w-full text-lg font-semibold wrap-anywhere @xs:text-2xl",
            !shown && "text-black/60",
          )}
        >
          {shown ||
            t({
              description:
                "Stands in for the learner's name on the certificate drawn on the Profile page while the name field is empty.",
              message: "Your name",
            })}
        </span>
        <span className="h-1 w-2/5 rounded-full bg-black/10" />
      </div>
      <figcaption className="text-muted-foreground text-center text-sm text-balance">
        {t("Name on your certificates")}
      </figcaption>
    </figure>
  );
}
