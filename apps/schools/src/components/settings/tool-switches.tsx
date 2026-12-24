"use client";

import { switchToolAction } from "@/lib/settings-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Switch } from "@zoonk/ui/components/switch";
import {
  ClipboardCheckIcon,
  FileTextIcon,
  FlagIcon,
  type LucideIcon,
  MessageCircleIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";

type Tool = "attendance" | "marks" | "messages" | "readsPlans";

function useToolWords(marks: string): Record<Tool, { icon: LucideIcon; name: string }> {
  const t = useExtracted();

  return {
    attendance: { icon: ClipboardCheckIcon, name: t("Attendance") },
    marks: { icon: FlagIcon, name: marks },
    messages: { icon: MessageCircleIcon, name: t("Messages to families") },
    readsPlans: { icon: FileTextIcon, name: t("Someone reads lesson plans first") },
  };
}

/** Off means it isn't there, for anyone. Turning it on again brings its records back. */
export function ToolSwitches({
  marks,
  schoolId,
  tools,
}: {
  /** What this place calls them, such as "Grades". */
  marks: string;
  schoolId: string;
  tools: { on: boolean; tool: Tool }[];
}) {
  const words = useToolWords(marks);
  const { change } = useChange();

  const [shown, show] = useOptimistic(tools, (all, next: { on: boolean; tool: Tool }) =>
    all.map((one) => (one.tool === next.tool ? next : one)),
  );

  return (
    <ListGroup>
      {shown.map(({ on, tool }) => {
        const { icon: Icon, name } = words[tool];

        return (
          <ListRow className="items-center" key={tool}>
            <ListRowIcon>
              <Icon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <Switch
              aria-label={name}
              checked={on}
              onCheckedChange={(next) =>
                change(() => switchToolAction({ on: next, schoolId, tool }), {
                  show: () => show({ on: next, tool }),
                })
              }
            />
          </ListRow>
        );
      })}
    </ListGroup>
  );
}

const ROWS = ["w-24", "w-36", "w-40"];

export function ToolSwitchesSkeleton() {
  return (
    <ListGroup aria-hidden="true">
      {ROWS.map((width) => (
        <ListRow className="items-center" key={width}>
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <ListRowContent>
            <Skeleton className={`${width} h-3.5 rounded-sm`} />
          </ListRowContent>
          <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
        </ListRow>
      ))}
    </ListGroup>
  );
}
