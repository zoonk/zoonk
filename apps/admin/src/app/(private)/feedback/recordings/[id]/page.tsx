import {
  AdminDetailBody,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { ClipPlayer } from "@/components/clip-player";
import { MainActionBar } from "@/components/main-action-bar";
import { getDisputedRecording } from "@/data/disputed-recordings/get-disputed-recording";
import { listDisputedRecordings } from "@/data/disputed-recordings/list-disputed-recordings";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { readQueryParam } from "@/lib/query-param";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { BottomBarSkeleton } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatDaysLeft } from "../_utils/recording-labels";
import {
  RecordingLabelBar,
  RecordingLabelFields,
  RecordingLabelForm,
} from "./recording-label-form";
import { RecordingVerdicts } from "./recording-verdicts";

export const metadata: Metadata = { title: "Disputed recording" };

const RECORDING_PARENTS = [{ href: "/feedback/recordings", label: "Disputed recordings" }];

export default function DisputedRecordingPage({
  params,
  searchParams,
}: PageProps<"/feedback/recordings/[id]">) {
  return (
    <AdminDetailPage>
      <Suspense fallback={<RecordingSkeleton />}>
        <RecordingContent params={params} searchParams={searchParams} />
      </Suspense>
    </AdminDetailPage>
  );
}

/** After a label, the bar offers the next recording waiting, so a staff person works the queue. */
async function NextRecordingBar({ currentId }: { currentId: string }) {
  const { takes } = await listDisputedRecordings("unlabeled", 1);
  const next = takes.find((take) => take.id !== currentId);

  if (!next) {
    return null;
  }

  return <MainActionBar href={`/feedback/recordings/${next.id}`}>Next recording</MainActionBar>;
}

async function RecordingContent({
  params,
  searchParams,
}: Pick<PageProps<"/feedback/recordings/[id]">, "params" | "searchParams">) {
  const timeZone = await getAdminTimeZone();
  const [{ id }, query] = await Promise.all([params, searchParams]);

  if (!isUuid(id)) {
    notFound();
  }

  const [take, now] = await Promise.all([getDisputedRecording(id), getRequestInstant()]);

  if (!take) {
    notFound();
  }

  const header = (
    <AdminDetailHeader
      facts={[
        languageName(take.language),
        `Disputed ${formatDate(take.disputedAt, { timeZone })}`,
        `Deleted in ${formatDaysLeft(take.expiresAt, now).toLowerCase()}`,
        take.labeled &&
          [
            `Labeled ${formatDate(take.labeled.labeledAt, { timeZone })}`,
            take.labeled.labeledBy?.name,
          ]
            .filter(Boolean)
            .join(" by "),
      ]}
      parents={RECORDING_PARENTS}
      title={take.sentence}
    />
  );

  const player = <ClipPlayer url={`/feedback/recordings/${take.id}/audio`} />;

  if (take.labeled && readQueryParam(query.change) !== "1") {
    return (
      <>
        {header}
        <AdminDetailBody bar={<NextRecordingBar currentId={take.id} />}>
          {player}
          <RecordingVerdicts take={take} />
        </AdminDetailBody>
      </>
    );
  }

  return (
    <>
      {header}
      <RecordingLabelForm
        initial={{
          flaggedWords: take.labeled?.flaggedWords ?? [],
          label: take.labeled?.label ?? null,
          unscoredWords: take.labeled?.unscoredWords ?? [],
        }}
        takeId={take.id}
      >
        <AdminDetailBody bar={<RecordingLabelBar />}>
          {player}
          <RecordingLabelFields words={take.sentenceWords} />
        </AdminDetailBody>
      </RecordingLabelForm>
    </>
  );
}

function RecordingSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={RECORDING_PARENTS} />
      <AdminDetailBody bar={<BottomBarSkeleton />}>
        <Skeleton className="h-13.5 w-full max-w-md rounded-full" />
        <div className="max-w-column flex flex-col gap-3">
          <Skeleton className="h-5 w-72" />
          <div className="grid gap-2 sm:grid-cols-3">
            <Skeleton className="h-16 rounded-lg" />
            <Skeleton className="h-16 rounded-lg" />
            <Skeleton className="h-16 rounded-lg" />
          </div>
        </div>
      </AdminDetailBody>
    </>
  );
}
