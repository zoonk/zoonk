import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { HeartHandshakeIcon, SchoolIcon, SparklesIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export async function SettingsList({ school }: { school: string }) {
  const t = await getExtracted();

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
      <ListRowLink href="/settings/talk">
        <ListRowIcon>
          <HeartHandshakeIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Who students can ask for")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
      <ListRowLink href="/settings/ai">
        <ListRowIcon>
          <SparklesIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Artificial intelligence")}</ListRowTitle>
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
