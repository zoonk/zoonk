import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { SheetsToSign } from "@/components/required/sheet-to-sign";
import { UnfinishedSheets } from "@/components/required/unfinished-sheets";
import { getRequirementPath } from "@/lib/required-paths";
import { getSheets } from "@/lib/required-reads";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/sheets/[training]">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title of a page of certificates to print and sign by hand.",
    message: "Certificates to sign",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function SheetsPage({ params }: Pick<Props, "params">) {
  const [t, title, { company, training }] = await Promise.all([getExtracted(), getTitle(), params]);
  const { sheets, ...given } = await getSheets(company, training);
  const ready = sheets.filter(({ missing }) => missing.length === 0);
  const waiting = sheets.filter(({ missing }) => missing.length > 0);

  return (
    <Paper
      back={{ href: getRequirementPath(company, training), label: given.title }}
      bar={ready.length > 0 && <PrintBar />}
    >
      <div className="flex flex-col gap-2 pb-8 print:hidden">
        <PageTitle>{title}</PageTitle>
        {ready.length > 0 && (
          <p className="text-muted-foreground max-w-prose text-sm">
            {t({
              description:
                "Over certificates to print. The signed paper is the document the law wants.",
              message: "Have both people sign each one, add a photo of it, and keep the paper.",
            })}
          </p>
        )}
      </div>
      {waiting.length > 0 && (
        <UnfinishedSheets company={company} sheets={waiting} trainingId={training} />
      )}
      <SheetsToSign {...given} sheets={ready} />
    </Paper>
  );
}
