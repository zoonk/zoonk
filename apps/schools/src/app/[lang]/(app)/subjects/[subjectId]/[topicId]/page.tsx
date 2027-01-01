import { ListPage } from "@/components/app/list-page";
import { StudentChildPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { Doors } from "@/components/look/doors";
import { LessonDoor } from "@/components/student-app/topic-doors";
import { getOwnTopicPath, getSubjectPath } from "@/lib/own-subject-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMySubject } from "@zoonk/core/schools/student/get-my-subjects";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/subjects/[subjectId]/[topicId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "One topic of a school subject, such as ratios.", message: "Topic" }),
  };
}

async function Topic({ params }: Props) {
  const [language, { subjectId, topicId }] = await Promise.all([getAppLocale(), params]);
  const answer = await getMySubject({ classSubjectId: subjectId });

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next={getOwnTopicPath({ classSubjectId: subjectId, topicId })} />;
  }

  const { languages, subject, topics } = readyOrMissing(answer);
  const topic = topics.find(({ id }) => id === topicId);

  if (!topic) {
    notFound();
  }

  return (
    <StudentChildPage
      back={{
        href: getSubjectPath(subjectId),
        label: readName({ language, languages, name: subject.name }),
      }}
      title={topic.title}
    >
      <Doors>
        {topic.lessons.map((lesson) => (
          <LessonDoor key={lesson.key} languages={languages} lesson={lesson} subject={subject} />
        ))}
      </Doors>
    </StudentChildPage>
  );
}

export default async function TopicPage(props: Props) {
  const t = await getExtracted();

  return (
    <ListPage back={{ href: "/subjects", label: t("Subjects") }}>
      <Topic {...props} />
    </ListPage>
  );
}
