import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

/** A course is added from the class that gets it. */
async function ToClasses() {
  return redirect({ href: "/classes", locale: await getAppLocale() });
}

export default function CoursesPage() {
  return (
    <Suspense>
      <ToClasses />
    </Suspense>
  );
}
