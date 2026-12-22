"use client";

import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { LearnerAvatar } from "../components/account/user-avatar";
import { useLearnerSite } from "../components/learn/learner-site";

/** Whose account it is, opening its profile where the site has one to send them to. */
export function SettingsProfileRow({ email, name }: { email: string; name: string }) {
  const { profile } = useLearnerSite().places;

  return (
    profile && (
      <ListGroup>
        <ListRowLink className="@container" href={profile}>
          <span className="stacked:size-[36px] flex size-14 shrink-0 self-center overflow-hidden rounded-full text-xl">
            <LearnerAvatar />
          </span>
          <ListRowContent>
            <ListRowTitle className="text-lg font-semibold wrap-anywhere">{name}</ListRowTitle>
            <ListRowDescription className="wrap-anywhere">{email}</ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}
