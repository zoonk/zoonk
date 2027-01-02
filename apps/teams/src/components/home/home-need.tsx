import { CourseField } from "@/components/courses/need/course-field";
import { useExtracted } from "next-intl";

/** With nothing waiting: the one question, in the cover's place. */
export function HomeNeed({
  children,
  company,
  need,
  size,
}: {
  children?: React.ReactNode;
  company: string;
  need?: string;
  size?: "large";
}) {
  const t = useExtracted();

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-10 lg:py-24">
      <h2 className="text-headline text-center text-balance">{t("What does your team need?")}</h2>
      <CourseField company={company} need={need} size={size} />
      {children}
    </section>
  );
}
