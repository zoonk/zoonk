import { PageSubtitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

export function ZoonkForTeams() {
  const t = useExtracted();

  return (
    <span className="flex items-center gap-2.5">
      <SiteLogo className="size-7" />
      <span className="text-sm font-semibold">
        {t({
          description:
            "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for teams”, our service for training a company's people.",
          message: "for teams",
        })}
      </span>
    </span>
  );
}

export function StepPage({
  bar,
  children,
  end,
  mark,
  subtitle,
  title,
  wide = false,
}: {
  bar?: React.ReactNode;
  children?: React.ReactNode;
  end?: { href: string; label: string };
  mark?: React.ReactNode;
  subtitle?: React.ReactNode;
  title: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        // The way out ends where its word does, so its box passes the screen by a pixel on a phone.
        "bg-background text-foreground flex min-h-dvh flex-col overflow-x-clip px-(--page-gutter)",
        FRAME_GUTTER_CLASS,
      )}
    >
      <header className="flex h-16 shrink-0 items-center justify-between gap-4">
        {mark ?? <ZoonkForTeams />}
        {end && (
          <LearnLink
            className={buttonVariants({ edge: "end", size: "bar", variant: "ghost" })}
            href={end.href}
          >
            {end.label}
          </LearnLink>
        )}
      </header>
      <main
        className={cn(
          "mx-auto flex w-full max-w-155 flex-1 flex-col pt-4 pb-10 lg:pt-14",
          wide && "lg:max-w-240",
        )}
      >
        <PageTitle variant="headline">{title}</PageTitle>
        {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
        {children && <div className="mt-8 flex flex-col gap-10">{children}</div>}
      </main>
      {bar}
    </div>
  );
}

export function StepSkeleton() {
  return (
    <StepPage title={<PendingTitle />}>
      <RowsSkeleton />
    </StepPage>
  );
}
