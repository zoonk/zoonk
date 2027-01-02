"use client";

import { MoreMenu } from "@/components/more-menu";
import { getLawsPath, getRequiredPath } from "@/lib/required-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { AwardIcon, DownloadIcon, PlusIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** On a phone what each opens is said by its icon, and read aloud. */
const LABEL_CLASS = "max-sm:sr-only";

export function RequiredBar({
  company,
  hasTrainings,
  sent,
}: {
  company: string;
  /** With none the page's own cover adds the first, and there's nothing to prove. */
  hasTrainings: boolean;
  /** Certificates from elsewhere that wait for somebody's yes. */
  sent: number;
}) {
  const t = useExtracted();

  return (
    <div className="flex items-center gap-2">
      {hasTrainings && (
        <>
          <LearnLink
            className={buttonVariants({ size: "bar", variant: "outline" })}
            href={getRequiredPath(company, "/inspector")}
          >
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            <span className={LABEL_CLASS}>
              {t({
                description: "A button. Opens the proof that people took what's required.",
                message: "Proof",
              })}
            </span>
          </LearnLink>
          <LearnLink className={buttonVariants({ size: "bar" })} href={getLawsPath(company)}>
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            <span className={LABEL_CLASS}>
              {t({
                description: "A button. Opens the laws on training a company can add to its list.",
                message: "Add",
              })}
            </span>
          </LearnLink>
        </>
      )}
      <MoreMenu>
        {sent > 0 && (
          <DropdownMenuItem render={<LearnLink href={getRequiredPath(company, "/certificates")} />}>
            <AwardIcon aria-hidden="true" />
            {t({
              description:
                "Row that opens certificates people sent from other schools, for somebody to say if they count.",
              message: "Certificates to check",
            })}
            <span className="text-muted-foreground ms-auto font-mono text-xs tabular-nums">
              {sent}
            </span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<LearnLink href={getRequiredPath(company, "/past")} />}>
          <UploadIcon aria-hidden="true" />
          {t({
            description:
              "Row that brings in what people were taught before the company used Zoonk.",
            message: "Training from before Zoonk",
          })}
        </DropdownMenuItem>
      </MoreMenu>
    </div>
  );
}
