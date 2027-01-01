import { CoursesPage } from "@/components/courses/shelf/courses-page";
import { FromZoonk } from "@/components/courses/shelf/from-zoonk";
import { LANGUAGE_PARAM } from "@/lib/library-paths";
import { isValidLocale } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/courses/library">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of the courses zoonk.com has, for a company to give.",
      message: "Zoonk’s courses",
    }),
  };
}

async function Shelves({
  searchParams,
  ...shelved
}: Omit<React.ComponentProps<typeof FromZoonk>, "opensOn"> & Pick<Props, "searchParams">) {
  const language = (await searchParams)[LANGUAGE_PARAM];

  return (
    <FromZoonk
      opensOn={typeof language === "string" && isValidLocale(language) ? language : null}
      {...shelved}
    />
  );
}

export default function LibraryPage({ params, searchParams }: Props) {
  return (
    <CoursesPage params={params} tab="library">
      {(shelved) => <Shelves params={params} searchParams={searchParams} {...shelved} />}
    </CoursesPage>
  );
}
