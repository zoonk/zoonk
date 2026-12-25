"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { firstCharacter } from "@zoonk/ui/lib/first-character";
import { cn } from "@zoonk/ui/lib/utils";
import { User } from "lucide-react";
import { useFrameLearner } from "../learner/learner-seed-provider";

/** A guest has no name of their own (auth calls them "Anonymous"), so they get the plain person icon. */
export function UserAvatar({ image, name }: { image?: string | null; name?: string | null }) {
  const fallback = firstCharacter(name ?? "").toUpperCase() || <User size={16} />;

  return (
    <Avatar className="size-full cursor-pointer">
      <AvatarImage src={image || undefined} />
      <AvatarFallback>{fallback}</AvatarFallback>
    </Avatar>
  );
}

export function PendingAccountAvatar({ className }: { className?: string }) {
  return (
    <Skeleton
      as="span"
      aria-hidden="true"
      className={cn("signed-in:flex hidden shrink-0 overflow-hidden rounded-full", className)}
    />
  );
}

export function LearnerAvatar() {
  const learner = useFrameLearner();

  if (learner.status !== "ready") {
    return <UserAvatar />;
  }

  const { account, identity } = learner.summary;

  return (
    <UserAvatar
      image={account.image}
      name={identity.isAnonymous ? null : account.name || account.email}
    />
  );
}
