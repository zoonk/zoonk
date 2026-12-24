import { SignInGate } from "@/components/app/sign-in-gate";
import { NewMessage } from "@/components/messages/new-message";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRecipients } from "@zoonk/core/schools/messages/get-messages";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/messages/new">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "[button] Writes to families.", message: "New message" }) };
}

const toOne = (value: string | string[] | undefined) =>
  typeof value === "string" && isUuid(value) ? value : null;

async function Writing({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { class: asked, for: forPerson, school, welcome }, mine] = await Promise.all([
    getExtracted(),
    searchParams,
    getMySchools(),
  ]);

  const classId = toOne(asked);
  const schoolId = toOne(school);

  if (!mine) {
    return <SignInGate next="/messages" />;
  }

  if (classId) {
    const recipients = readyOrMissing(await getRecipients({ classId }));

    const forPersonId = toOne(forPerson) ?? undefined;
    const newcomer = recipients.students.find(({ personId }) => personId === forPersonId);

    return (
      <NewMessage
        classId={classId}
        forPersonId={forPersonId}
        recipients={recipients}
        schoolId={recipients.schoolId}
        startsWith={
          welcome && newcomer
            ? t({
                description:
                  "A message a school may send the family of a new student. {name} is the student and {className} the class.",
                message:
                  "Welcome! {name} is in {className} from now on. Write to me here whenever you need to.",
                values: { className: recipients.className, name: newcomer.name },
              })
            : undefined
        }
      />
    );
  }

  const areas = schoolId ? await getMyAreas({ schoolId }) : {};

  return schoolId && areas.messages === "change" ? (
    <NewMessage classId={null} recipients={null} schoolId={schoolId} />
  ) : (
    notFound()
  );
}

export default async function NewMessagePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/messages", label: t("Messages") }}
      className="gap-8"
      measure="column"
      title={t({ description: "[button] Writes to families.", message: "New message" })}
    >
      <Suspense
        fallback={
          <div aria-hidden="true" className="flex flex-col gap-6">
            <Skeleton className="h-10 w-72 max-w-full rounded-lg" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        }
      >
        <Writing searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
