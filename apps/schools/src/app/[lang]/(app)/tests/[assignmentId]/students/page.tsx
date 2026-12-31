import { ResultPage } from "@/components/tests/result-page";
import { TestStudents } from "@/components/tests/test-students";
import { getTestStudentsPath } from "@/lib/check-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle() {
  const t = await getExtracted();
  return t({ description: "Opens what each student got in a test.", message: "Each student" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function TestStudentsPage({
  params,
}: PageProps<"/[lang]/tests/[assignmentId]/students">) {
  return (
    <ResultPage getPath={getTestStudentsPath} params={params} title={await getTitle()}>
      {({ isFirst, mayChange, mayCountLate, students, way }, assignmentId) => (
        <TestStudents
          assignmentId={assignmentId}
          isFirst={isFirst}
          mayChange={mayChange}
          mayCountLate={mayCountLate}
          students={students}
          way={way}
        />
      )}
    </ResultPage>
  );
}
