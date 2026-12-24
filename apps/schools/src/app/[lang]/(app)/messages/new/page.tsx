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
  const [{ class: asked, for: forPerson, school }, mine] = await Promise.all([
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

    return (
      <NewMessage
        classId={classId}
        forPersonId={toOne(forPerson) ?? undefined}
        recipients={recipients}
        schoolId={recipients.schoolId}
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
