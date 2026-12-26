import { Field } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";

/** The picture a shared link to a site shows: `site` beside our logo, then its headline and its screens. */
export function ShareCard({ children, site }: { children: React.ReactNode; site: string }) {
  return (
    <div className="st h-[630px] w-[1200px] overflow-hidden" data-slot="demo-content">
      <Field clip first style={{ height: 630, marginTop: 0, paddingTop: 0 }} tone="blue">
        <span className="st-logo absolute top-14 left-16 gap-3 text-2xl font-semibold tracking-tight">
          <SiteLogo />
          {site}
        </span>
        {children}
      </Field>
    </div>
  );
}
