"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { initialsOf } from "@zoonk/ui/lib/person-initials";
import { User } from "lucide-react";
import { useFrameLearner } from "../learner/learner-seed-provider";

/**
 * The account's own mark, filling the box it's put in. It's decoration: what it stands in or beside
 * says the name. A guest has no name of their own (auth calls
 * them "Anonymous"), so they get the plain person icon.
 */
export function UserAvatar({ image, name }: { image?: string | null; name?: string | null }) {
  return (
    <Avatar aria-hidden="true" className="@container size-full">
      <AvatarImage src={image || undefined} />
      <AvatarFallback className="text-[max(36cqw,0.625rem)] font-medium">
        {name ? initialsOf(name) : <User size={16} />}
      </AvatarFallback>
    </Avatar>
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
