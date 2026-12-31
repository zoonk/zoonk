import { getClassPlanPath } from "@/lib/library-paths";
import { readId } from "@/lib/read-query";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Search = Pick<PageProps<"/[lang]/library/from-file">, "searchParams">;

/** A file goes in the library's own field, or in the one of the class it was opened from. */
async function ToField({ searchParams }: Search) {
  const [locale, query] = await Promise.all([getAppLocale(), searchParams]);
  const classId = readId(query.class);
  return redirect({ href: classId ? getClassPlanPath(classId) : "/library", locale });
}

export default function FromFilePage(props: Search) {
  return (
    <Suspense>
      <ToField {...props} />
    </Suspense>
  );
}
