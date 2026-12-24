import { ReadingCompany } from "@zoonk/ui/patterns/company-page/reading-company";
import { useExtracted } from "next-intl";

/** The website someone just typed being read, as the site where they typed it draws it too. */
export function ReadingWebsite(props: Omit<React.ComponentProps<typeof ReadingCompany>, "title">) {
  const t = useExtracted();

  return (
    <ReadingCompany
      title={t({
        description:
          "Title while we read the website of a company that just typed its address, before we show who we think it is.",
        message: "Reading your website",
      })}
      {...props}
    />
  );
}
