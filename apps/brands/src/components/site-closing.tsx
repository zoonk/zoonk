import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { WEBSITE_AGAIN_ID } from "./section-ids";
import { WebsiteBox } from "./website-box";

/** Every page ends on the question again, over its box. */
export function SiteClosing() {
  const t = useExtracted();

  return (
    <Field aria-labelledby="closing-title" tone="blue">
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline id="closing-title" size="wide">
          {t.rich({
            description:
              "The last question on the companies' site, over the box where a visitor types their website. <em> marks the part on its own line.",
            message: "So, what’s <em>your website?</em>",
            values: { em },
          })}
        </Headline>
        <WebsiteBox id={WEBSITE_AGAIN_ID} />
      </div>
    </Field>
  );
}
