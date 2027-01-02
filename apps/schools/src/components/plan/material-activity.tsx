"use client";

import { InLanguage } from "../app/in-language";
import { ActivityWords } from "./activity-words";

/** An activity as its teacher reads it, all of it in the language it's written in. */
export function MaterialActivity({
  language,
  ...activity
}: React.ComponentProps<typeof ActivityWords> & { language: string }) {
  return (
    <InLanguage language={language}>
      <ActivityWords {...activity} />
    </InLanguage>
  );
}
