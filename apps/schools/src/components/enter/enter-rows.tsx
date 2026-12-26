"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { KeyRoundIcon, LogInIcon, PlusIcon, ScanQrCodeIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The other ways in, under the one this screen asks for. */
export function OtherWays({
  onAnotherClass,
  showsCamera = true,
  showsCode = false,
}: {
  onAnotherClass?: () => void;
  showsCamera?: boolean;
  /** Back to the class's code, from a screen that has no box for it. */
  showsCode?: boolean;
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      {showsCamera && (
        <ListRowLink href="/card">
          <ListRowIcon>
            <ScanQrCodeIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Use my card")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
      {showsCode && (
        <ListRowLink href="/student">
          <ListRowIcon>
            <KeyRoundIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Use my class’s code")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
      {onAnotherClass && (
        <ListRowButton onClick={onAnotherClass}>
          <ListRowIcon>
            <PlusIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Another class")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      )}
      <ListRowLink href="/login">
        <ListRowIcon>
          <LogInIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("I’m not a student")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
