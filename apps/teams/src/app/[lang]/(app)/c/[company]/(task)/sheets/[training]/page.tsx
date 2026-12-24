import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { SheetsToSign } from "@/components/required/sheet-to-sign";
import { getRequirementPath } from "@/lib/required-paths";
import { getSheets } from "@/lib/required-reads";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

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

async function Sheets({ params }: Pick<Props, "params">) {
  const [t, title, { company, training }] = await Promise.all([getExtracted(), getTitle(), params]);
  const sheets = await getSheets(company, training);

  return (
    <Paper
      back={{ href: getRequirementPath(company, training), label: sheets.title }}
      bar={<PrintBar />}
    >
      <div className="flex flex-col gap-2 pb-8 print:hidden">
        <PageTitle>{title}</PageTitle>
        <p className="text-muted-foreground max-w-prose text-sm">
          {t({
            description:
              "Over certificates to print. The signed paper is the document the law wants.",
            message: "Have both people sign each one, add a photo of it, and keep the paper.",
          })}
        </p>
      </div>
      <SheetsToSign {...sheets} />
    </Paper>
  );
}

export default function SheetsPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <Sheets params={params} />
    </Suspense>
  );
}
