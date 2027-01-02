import { ListPage } from "@/components/app/list-page";
import { StudentChildPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { Doors } from "@/components/look/doors";
import { FirstCards } from "@/components/look/first-ones";
import { ItemDoor } from "@/components/student-app/item-door";
import { getOwnDonePath, getSubjectPath } from "@/lib/own-subject-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMySubject } from "@zoonk/core/schools/student/get-my-subjects";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/subjects/[subjectId]/work">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "What a student handed in, in one subject.", message: "Your work" }),
  };
}

async function HandedIn({ params }: Props) {
  const [t, language, { subjectId }] = await Promise.all([getExtracted(), getAppLocale(), params]);
  const answer = await getMySubject({ classSubjectId: subjectId });

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next={getOwnDonePath(subjectId)} />;
  }

  const { languages, subject, work } = readyOrMissing(answer);

  return (
    <StudentChildPage
      back={{
        href: getSubjectPath(subjectId),
        label: readName({ language, languages, name: subject.name }),
      }}
      title={t({ description: "What a student handed in, in one subject.", message: "Your work" })}
    >
      <Doors>
        <FirstCards
          cards={work.map((item) => (
            <ItemDoor
              item={item}
              key={item.key}
              languages={languages}
              state={item.isAgain ? undefined : "done"}
            >
              {item.isAgain &&
                t({
                  description: "Takes a test they already handed in once more.",
                  message: "Try again",
                })}
            </ItemDoor>
          ))}
        />
      </Doors>
    </StudentChildPage>
  );
}

export default async function OwnWorkPage(props: Props) {
  const t = await getExtracted();

  return (
    <ListPage back={{ href: "/subjects", label: t("Subjects") }}>
      <HandedIn {...props} />
    </ListPage>
  );
}
