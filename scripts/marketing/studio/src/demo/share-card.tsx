import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { cn } from "@zoonk/ui/lib/utils";

/** What a shared link to one of our sites shows: its headline beside two of its pages. */
export function ShareCard({
  children,
  headline,
  headlineClassName,
  service,
}: {
  children: React.ReactNode;
  headline: React.ReactNode;
  headlineClassName: string;
  service: string;
}) {
  return (
    <div className="st h-[630px] w-[1200px] overflow-hidden" data-slot="demo-content">
      <Field clip first style={{ height: 630, marginTop: 0, paddingTop: 0 }} tone="blue">
        <span className="st-logo absolute top-14 left-16 gap-3 text-2xl font-semibold tracking-tight">
          <SiteLogo />
          {service}
        </span>
        <Headline
          as="p"
          className={cn(
            "absolute bottom-14 left-16 text-[calc(84px*var(--fit))]!",
            headlineClassName,
          )}
        >
          {headline}
        </Headline>
        {children}
      </Field>
    </div>
  );
}
