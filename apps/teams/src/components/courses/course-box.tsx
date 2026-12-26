import { BoxLink } from "@/components/app/box-link";
import { getCompanyPath } from "@/lib/company-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { useNeedWords } from "./need-words";

export function CourseBox({ company }: { company: string }) {
  const { example, label } = useNeedWords();

  return (
    <BoxLink href={getCompanyPath(company, NEW_COURSE_PATH)} label={label} placeholder={example} />
  );
}
