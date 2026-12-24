import { Paper } from "@/components/required/paper";
import { PrintBar } from "@/components/required/print-bar";
import { SheetsToSign } from "@/components/required/sheet-to-sign";
import { getRequirementPath } from "@/lib/required-paths";
import { getSheets } from "@/lib/required-reads";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/sheets/[training]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title of a page of certificates to print and sign by hand.",
      message: "Certificates to sign",
    }),
  };
}

async function Sheets({ params }: Pick<Props, "params">) {
  const [t, { company, training }] = await Promise.all([getExtracted(), params]);
  const sheets = await getSheets(company, training);

  return (
    <Paper
      bar={
        <PrintBar
          back={
            <LearnLink
              className={buttonVariants({ size: "xl", variant: "outline" })}
              href={getRequirementPath(company, training)}
            >
              {t("Back")}
            </LearnLink>
          }
        />
      }
    >
      <p className="text-muted-foreground max-w-prose pb-8 text-sm print:hidden">
        {t({
          description:
            "Over certificates to print. The signed paper is the document the law wants.",
          message:
            "Print these and have both people sign each one. Then add a photo of it, and keep the paper: it’s the document an inspector asks for.",
        })}
      </p>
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
