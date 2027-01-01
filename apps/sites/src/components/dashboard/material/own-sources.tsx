"use client";

import { listOwnSourcesAction } from "@/lib/dashboard/draft-ask-actions";
import { type OwnSource } from "@zoonk/core/brands/draft-asks/list-own-sources";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { safeAsync } from "@zoonk/utils/error";
import { FileTextIcon, GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

/** What the company gave us before, to write from without sending it again. */
export function OwnSources({
  onPick,
  picked,
}: {
  onPick: (source: OwnSource) => void;
  picked: readonly string[];
}) {
  const t = useExtracted();
  const [sources, setSources] = useState<readonly OwnSource[]>([]);

  useEffect(() => {
    let isOpen = true;

    void safeAsync(() => listOwnSourcesAction()).then(({ data }) => {
      if (isOpen && data?.status === "ready") {
        setSources(data.sources);
      }
    });

    return () => {
      isOpen = false;
    };
  }, []);

  const left = sources.filter(({ id }) => !picked.includes(id));

  return left.length === 0 ? null : (
    <ListGroup aria-label={t("Your sources")}>
      {left.map((source) => (
        <ListRowButton key={source.id} onClick={() => onPick(source)}>
          <ListRowIcon>
            {source.isFile ? <FileTextIcon aria-hidden="true" /> : <GlobeIcon aria-hidden="true" />}
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{source.title}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}
