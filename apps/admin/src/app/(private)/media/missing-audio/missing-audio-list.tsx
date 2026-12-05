import { AdminSection } from "@/components/admin-section";
import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTableRow, AdminTableRowLink } from "@/components/admin-table-row";
import {
  MAX_MISSING_AUDIO_ROWS,
  type MissingAudioResource,
  listMissingAudio,
} from "@/data/media/list-missing-audio";
import { languageName } from "@/lib/language-filter";
import { type MissingAudioResourceKind } from "@zoonk/core/staff/missing-audio";
import { TableCell } from "@zoonk/ui/components/table";
import Link from "next/link";
import { MissingAudioUploadForm } from "./missing-audio-upload-form";

/** The upload sits under its text, so a phone shows the row's action without scrolling sideways. */
const MISSING_AUDIO_COLUMNS: AdminTableColumn[] = [
  { label: "Text", twoLines: true },
  { label: "Language" },
  { label: "Used in", size: "text" },
];

function getQueueDescription(total: number): string | undefined {
  return total > MAX_MISSING_AUDIO_ROWS
    ? `Showing the first ${MAX_MISSING_AUDIO_ROWS}. Uploads clear rows, so the next ones appear.`
    : undefined;
}

export async function MissingAudioList() {
  "use cache: private";

  const { sentenceTotal, sentences, wordTotal, words } = await listMissingAudio();

  return (
    <div className="flex flex-col gap-8">
      <AdminSection description={getQueueDescription(wordTotal)} title={`Words (${wordTotal})`}>
        <MissingAudioTable emptyLabel="Every word has audio." kind="word" resources={words} />
      </AdminSection>

      <AdminSection
        description={getQueueDescription(sentenceTotal)}
        title={`Sentences (${sentenceTotal})`}
      >
        <MissingAudioTable
          emptyLabel="Every sentence has audio."
          kind="sentence"
          resources={sentences}
        />
      </AdminSection>
    </div>
  );
}

function MissingAudioTable({
  emptyLabel,
  kind,
  resources,
}: {
  emptyLabel: string;
  kind: MissingAudioResourceKind;
  resources: MissingAudioResource[];
}) {
  return (
    <AdminTableColumns
      columns={MISSING_AUDIO_COLUMNS}
      emptyLabel={emptyLabel}
      isEmpty={resources.length === 0}
    >
      {resources.map((resource) => (
        <AdminTableRow key={resource.id}>
          <TableCell className="whitespace-normal" data-stacked>
            <div className="flex flex-col items-start gap-2">
              <span className="font-medium">{resource.text}</span>
              <MissingAudioUploadForm
                resourceId={resource.id}
                resourceKind={kind}
                text={resource.text}
              />
            </div>
          </TableCell>
          <TableCell>{languageName(resource.targetLanguage)}</TableCell>
          <TableCell className="whitespace-normal">
            <MissingAudioLessons kind={kind} resource={resource} />
          </TableCell>
        </AdminTableRow>
      ))}
    </AdminTableColumns>
  );
}

function MissingAudioLessons({
  kind,
  resource,
}: {
  kind: MissingAudioResourceKind;
  resource: MissingAudioResource;
}) {
  const hiddenCount = resource.lessonCount - resource.lessons.length;

  if (resource.lessons.length === 0) {
    return (
      <span className="text-muted-foreground text-sm">
        {kind === "word" ? "Word banks and answer choices" : "Not in a lesson's list"}
      </span>
    );
  }

  return (
    <span className="flex flex-col gap-0.5 text-sm">
      {resource.lessons.map((lesson, index) => {
        const LessonLink = index === 0 ? AdminTableRowLink : Link;

        return (
          <LessonLink
            className={index > 0 ? "flex min-h-11 items-center hover:underline" : undefined}
            href={`/lessons/${lesson.id}`}
            key={lesson.id}
            prefetch={false}
          >
            {lesson.title}
          </LessonLink>
        );
      })}
      {hiddenCount > 0 ? (
        <span className="text-muted-foreground text-xs">and {hiddenCount} more</span>
      ) : null}
    </span>
  );
}

export function MissingAudioListSkeleton() {
  return <AdminTableColumnsSkeleton columns={MISSING_AUDIO_COLUMNS} />;
}
