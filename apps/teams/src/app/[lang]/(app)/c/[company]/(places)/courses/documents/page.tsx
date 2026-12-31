import { CoursesPage } from "@/components/courses/shelf/courses-page";
import { OurDocuments } from "@/components/courses/shelf/our-documents";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/courses/documents">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Documents") };
}

export default function DocumentsPage({ params }: Props) {
  return (
    <CoursesPage params={params} tab="documents">
      {(shelved) => <OurDocuments {...shelved} />}
    </CoursesPage>
  );
}
