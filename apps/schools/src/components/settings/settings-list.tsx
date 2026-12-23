import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { SchoolIcon } from "lucide-react";

export function SettingsList({ school }: { school: string }) {
  return (
    <ListGroup>
      <ListRowLink href="/settings/school">
        <ListRowIcon>
          <SchoolIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{school}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}

export function SettingsListSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-14 items-center gap-3">
      <Skeleton className="size-5 rounded-md" />
      <Skeleton className="h-4 w-40 rounded-sm" />
    </div>
  );
}
