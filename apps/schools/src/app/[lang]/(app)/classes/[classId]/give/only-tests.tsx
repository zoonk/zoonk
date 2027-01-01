import { GiveTest } from "@/components/tests/give-test";
import { GiveSubjects } from "@/components/work/give-subjects";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { getGiveMenu } from "@zoonk/core/schools/work/get-to-give";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

export async function OnlyTests({
  classId,
  classSubjectId,
  forIds,
  seen: { languages, name },
  subjects,
}: {
  classId: string;
  classSubjectId: string;
  forIds: readonly string[];
  seen: SeenClass;
  subjects: SeenClass["subjects"];
}) {
  if (forIds.length > 0) {
    notFound();
  }

  const [t, menu] = await Promise.all([getExtracted(), getGiveMenu({ classSubjectId })]);

  return (
    <PlaceChildPage
      back={{ href: getClassPath(classId, classSubjectId), label: name }}
      title={t({ description: "Something a teacher may give a class.", message: "A test" })}
    >
      <GiveSubjects
        classId={classId}
        current={classSubjectId}
        languages={languages}
        subjects={subjects}
      />
      <GiveTest classSubjectId={classSubjectId} menu={readyOrMissing(menu) ?? notFound()} />
    </PlaceChildPage>
  );
}
