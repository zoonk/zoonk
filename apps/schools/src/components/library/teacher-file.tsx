"use client";

import { shrinkPhoto } from "@/lib/shrink-photo";
import { readTeacherFileAction, writeOwnLessonsAction } from "@/lib/teacher-file-actions";
import { useChange } from "@/lib/use-change";
import { type FileTopic, type ReadTeacherFile } from "@zoonk/core/schools/library/teacher-file";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { FileTextIcon, UploadIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ItemCode } from "./item-code";

const ACCEPT = ".pdf,.docx,.pptx,.txt,.md,image/jpeg,image/png,image/webp";
/** What one request to our servers can carry. */
const MAX_FILE = 4_000_000;

export type FileClass = {
  classSubjectId: string;
  gradeKey: string;
  /** "6A", or "6A, Science" for someone who teaches it more than one subject. */
  name: string;
};

type Found = Extract<ReadTeacherFile, { status: "ready" }>["data"] & { fileName: string };

/** Why a file gave nothing, in words that say what works instead. */
function useFileReasons() {
  const t = useExtracted();

  return {
    failed: t("We couldn’t read that file. Try again, or try a PDF."),
    noWords: t("We didn’t find any words in that file."),
    tooBig: t("That file is too big. Try one under 4 MB."),
    tooLong: t("That’s a lot of scanned pages. Bring up to 8 at a time."),
    tooMany: t("That’s all for today. You can bring more files tomorrow."),
    tooYoung: t("We don’t write lessons for students this young yet."),
  };
}

function PickFile({ busy, onPick }: { busy: boolean; onPick: (file: File) => void }) {
  const t = useExtracted();
  const [isOver, setIsOver] = useState(false);

  return (
    <div
      aria-busy={busy}
      className={cn(
        "border-input flex min-h-60 max-w-162 flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 py-10 text-center",
        isOver && "bg-muted",
      )}
      onDragLeave={() => setIsOver(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsOver(false);
        const [file] = event.dataTransfer.files;

        if (file && !busy) {
          onPick(file);
        }
      }}
    >
      <FileButton
        accept={ACCEPT}
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";

          if (file) {
            onPick(file);
          }
        }}
        size="lg"
      >
        {busy ? <Spinner /> : <UploadIcon aria-hidden="true" />}
        {busy ? t("Reading your file…") : t("Choose a file")}
      </FileButton>
      <p className="text-muted-foreground text-sm">
        {t("Your notes, a handout or a photo of a page")}
      </p>
    </div>
  );
}

function TopicRow({
  isOn,
  onChange,
  topic: { canDo, item, title },
}: {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  topic: FileTopic;
}) {
  return (
    <li>
      <label className={cn(LIST_ROW_INTERACTIVE_CLASS, "cursor-pointer")}>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
            <ListRowDescription>{canDo}</ListRowDescription>
          </ListRowContent>
          {item?.code && (
            <ListRowTrailing>
              <ItemCode>{item.code}</ItemCode>
            </ListRowTrailing>
          )}
        </ListRowBody>
        <Checkbox checked={isOn} className="self-center" onCheckedChange={onChange} />
      </label>
    </li>
  );
}

/** What the file can teach, for its teacher to pick from and to say it's theirs to use. */
function FoundTopics({
  found: { fileName, topics },
  mayUse,
  onDrop,
  onMayUse,
  onPick,
  picked,
}: {
  found: Found;
  mayUse: boolean;
  onDrop: () => void;
  onMayUse: (mayUse: boolean) => void;
  onPick: (picked: string[]) => void;
  picked: readonly string[];
}) {
  const t = useExtracted();

  return (
    <div className="flex max-w-162 flex-col gap-9">
      <div className="bg-muted/60 flex items-center gap-2.5 self-start rounded-xl py-1.5 ps-4 pe-1.5 text-sm">
        <FileTextIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 truncate">{fileName}</span>
        <Button
          aria-label={t("Take this file out")}
          onClick={onDrop}
          size="icon-sm"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      {topics.length > 0 ? (
        <>
          <PageSection>
            <PageSectionTitle>{t("What it can teach")}</PageSectionTitle>
            <ListGroup as="ul">
              {topics.map((topic) => (
                <TopicRow
                  isOn={picked.includes(topic.title)}
                  key={topic.title}
                  onChange={(isOn) =>
                    onPick(
                      isOn
                        ? [...picked, topic.title]
                        : picked.filter((title) => title !== topic.title),
                    )
                  }
                  topic={topic}
                />
              ))}
            </ListGroup>
          </PageSection>
          <label className="flex min-h-11 items-start gap-2.5 text-sm leading-6">
            <Checkbox checked={mayUse} className="mt-1" onCheckedChange={onMayUse} />
            {t("I wrote this or I’m allowed to use it. Only my school will see the lesson.")}
          </label>
        </>
      ) : (
        <p role="status">{t("We didn’t find anything to teach in this file.")}</p>
      )}
    </div>
  );
}

/** From a teacher's own notes to a lesson only their school has. */
export function TeacherFile({ classes }: { classes: readonly [FileClass, ...FileClass[]] }) {
  const t = useExtracted();
  const router = useRouter();
  const reasons = useFileReasons();
  const { change, pending } = useChange(reasons);
  const [reading, startReading] = useTransition();
  const [chosen, setChosen] = useState<FileClass>(classes[0]);
  const [found, setFound] = useState<Found | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [mayUse, setMayUse] = useState(false);
  const { classSubjectId, gradeKey } = chosen;

  const read = (given: File) => {
    startReading(async () => {
      const { data } = await safeAsync(async () => {
        const file = given.type.startsWith("image/") ? await shrinkPhoto(given) : given;

        return file.size > MAX_FILE
          ? ({ reason: "tooBig", status: "refused" } as const)
          : readTeacherFileAction(classSubjectId, gradeKey, file);
      });

      if (data?.status !== "ready") {
        showErrorToast(data?.status === "refused" ? reasons[data.reason] : reasons.failed);
        return;
      }

      const matched = data.data.topics.filter(({ item }) => item !== null);
      setFound({ ...data.data, fileName: given.name });
      setPicked((matched.length > 0 ? matched : data.data.topics).map(({ title }) => title));
      setMayUse(false);
    });
  };

  const write = () => {
    if (!found) {
      return;
    }

    change(
      () =>
        writeOwnLessonsAction({
          classSubjectId,
          gradeKey,
          mayUse: true,
          text: found.text,
          title: found.title,
          topics: found.topics
            .filter(({ title }) => picked.includes(title))
            .map(({ canDo, item, title }) => ({ canDo, itemId: item?.id ?? null, title })),
        }),
      { onDone: () => router.push("/library") },
    );
  };

  return (
    <PlaceChildPage
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      bar={
        found &&
        found.topics.length > 0 && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={pending} disabled={!mayUse || picked.length === 0} onClick={write}>
                {t({
                  description: "[button] Asks for the lessons a teacher picked from their file.",
                  message: "{count, plural, one {Write the lesson} other {Write # lessons}}",
                  values: { count: Math.max(picked.length, 1) },
                })}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      title={found?.title || t("A lesson from your own file")}
    >
      <div className="flex flex-col gap-9">
        {!found && classes.length > 1 && (
          <div
            aria-label={t({ description: "The classes a lesson is for.", message: "Who it’s for" })}
            className="flex flex-wrap gap-2"
            role="group"
          >
            {classes.map((one) => (
              <Toggle
                disabled={reading}
                key={`${one.classSubjectId}:${one.gradeKey}`}
                onPressedChange={() => setChosen(one)}
                pressed={one === chosen}
                size="lg"
                variant="outline"
              >
                {one.name}
              </Toggle>
            ))}
          </div>
        )}
        {found ? (
          <FoundTopics
            found={found}
            mayUse={mayUse}
            onDrop={() => setFound(null)}
            onMayUse={setMayUse}
            onPick={setPicked}
            picked={picked}
          />
        ) : (
          <PickFile busy={reading} onPick={read} />
        )}
      </div>
    </PlaceChildPage>
  );
}
