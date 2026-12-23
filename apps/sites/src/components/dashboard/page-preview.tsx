import { WantLabel } from "@zoonk/learn/company/want-label";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowUpIcon, PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The company's page in small, as a visitor first sees it. It's a picture: nothing in it can be pressed. */
export function PagePreview({
  className,
  color,
  example,
  logo,
  name,
  question,
}: {
  className?: string;
  color: string | null;
  example: string;
  logo: string | null;
  name: string;
  question: string;
}) {
  const t = useExtracted();

  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-background flex flex-col items-center gap-6 rounded-xl px-5 pt-5 pb-10 shadow-sm select-none sm:px-8 sm:pt-6 sm:pb-14",
        className,
      )}
    >
      <span className="flex max-w-full items-center gap-2 self-start text-sm font-semibold">
        <CompanyMark className="size-6" color={color} logo={logo} name={name} />
        <span className="truncate">{name}</span>
      </span>
      <span className="mt-2 max-w-md text-center text-2xl font-semibold tracking-[-0.03em] text-balance wrap-anywhere sm:mt-4 sm:text-3xl">
        {question}
      </span>
      <span className="border-input flex w-full max-w-md flex-col gap-8 rounded-2xl border p-4 text-base shadow-sm">
        <span className="line-clamp-2">
          <WantLabel /> <span className="text-muted-foreground wrap-anywhere">{example}</span>
        </span>
        <span className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-sm">
            <PaperclipIcon className="size-4 shrink-0" />
            <span className="truncate">{t("Add a file or link")}</span>
          </span>
          <span className={cn(buttonVariants(), "shrink-0 max-sm:hidden")}>
            {t("Build my plan")}
          </span>
          <span className={cn(buttonVariants({ size: "icon" }), "shrink-0 sm:hidden")}>
            <ArrowUpIcon />
          </span>
        </span>
      </span>
    </div>
  );
}
