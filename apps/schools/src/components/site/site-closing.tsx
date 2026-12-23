import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { SchoolBox } from "./school-box";

const TITLE_ID = "closing-title";

export async function SiteClosing() {
  const t = await getExtracted();

  return (
    <Field aria-labelledby={TITLE_ID} tone="blue">
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline id={TITLE_ID} size="wide">
          {t.rich({
            description:
              "The last question on the schools' site, over the box where a visitor types their school's name. <em> marks the part on its own line.",
            message: "So, which one is <em>your school?</em>",
            values: { em },
          })}
        </Headline>
        <SchoolBox id="school-again" />
      </div>
    </Field>
  );
}
