import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getExtracted } from "next-intl/server";

/** Where a lesson was inside someone else's page. The company is null while its own page isn't public. */
export async function GoneLesson({
  company,
}: {
  company: Pick<LiveSite, "canonicalHost" | "name"> | null;
}) {
  const t = await getExtracted();

  return (
    <main className="flex flex-col items-start gap-2 text-base">
      <p className="text-muted-foreground">
        {t({
          description:
            "Inside a company's own website, where one of its lessons used to play, before a link to its other lessons.",
          message: "This lesson isn’t here anymore.",
        })}
      </p>
      {company && (
        <a
          className="soft-link rounded-sm font-medium"
          href={`https://${company.canonicalHost}`}
          rel="noopener"
          target="_blank"
        >
          {t({
            description:
              "A link to a company's page of lessons, where one of its lessons used to play. {company} is its name.",
            message: "{company}’s lessons",
            values: { company: company.name },
          })}
        </a>
      )}
    </main>
  );
}
