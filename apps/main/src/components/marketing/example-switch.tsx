import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";
import { ExampleSwitchRow } from "./example-chips";

/** The example chips' row, with its scroll buttons named in the visitor's language. */
export async function ExampleSwitch(
  props: Omit<ComponentProps<typeof ExampleSwitchRow>, "scroll">,
) {
  const t = await getExtracted();

  return (
    <ExampleSwitchRow {...props} scroll={{ left: t("Scroll left"), right: t("Scroll right") }} />
  );
}
