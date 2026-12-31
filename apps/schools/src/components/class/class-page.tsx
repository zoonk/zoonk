import { getClassPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** A page behind one of a class's doors. Its way back is the class. */
export async function ClassPage({
  action,
  bar,
  children,
  seen: { hasLessons, id, name, schoolId },
  tab,
}: {
  /** What ends the title's row. */
  action?: React.ReactNode;
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  children: React.ReactNode;
  tab: "grades" | "plan" | "work";
  seen: Pick<SeenClass, "hasLessons" | "id" | "name" | "schoolId">;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const words = await getSchoolWords({ language, schoolId });

  const titles = {
    grades: words?.marks,
    plan: t({
      description: "[noun] What a class is going to be taught.",
      id: "classPlan",
      message: "Plan",
    }),
    work: hasLessons
      ? t({ description: "[class-work] What a class was given to do.", message: "Their work" })
      : t("Tests"),
  };

  return (
    <PlaceChildPage
      action={action}
      back={{ href: getClassPath(id), label: name }}
      bar={bar}
      title={titles[tab]}
    >
      {children}
    </PlaceChildPage>
  );
}
