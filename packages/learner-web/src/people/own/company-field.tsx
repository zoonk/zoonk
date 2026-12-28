"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { BrandMark } from "../../brands/brand-mark";
import { type FoundBrands } from "../../brands/find-brands-action";
import { PersonLink } from "../person-link";
import { LabeledField } from "./edit-sheet";
import { useFoundBrands } from "./use-found-brands";

type Mark = Pick<FoundBrands["brands"][number], "color" | "logo" | "name" | "slug">;

export type PickedCompany = { id: string; mark: Mark | null } | null;

export function CompanyField({
  isSchool,
  label,
  limit,
  name,
  onChange,
  picked,
}: {
  isSchool: boolean;
  label: string;
  limit: number;
  name: string;
  onChange: (value: { name: string; picked: PickedCompany }) => void;
  picked: PickedCompany;
}) {
  const t = useExtracted();
  const [isTyping, setIsTyping] = useState(false);
  const { brands } = useFoundBrands(isTyping && !picked ? name : "");

  return (
    <LabeledField label={label} value={name}>
      {(field) => (
        <>
          <Input
            autoComplete="off"
            {...field}
            maxLength={limit}
            onChange={(event) => {
              setIsTyping(true);
              onChange({ name: event.target.value, picked: null });
            }}
            value={name}
          />
          {picked && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
              {picked.mark && (
                <PersonLink
                  href={`/b/${picked.mark.slug}`}
                  className="soft-link hit-area relative flex min-w-0 items-center gap-2"
                >
                  <BrandMark brand={picked.mark} className="size-6" />
                  <span className="truncate">{picked.mark.name}</span>
                </PersonLink>
              )}
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  setIsTyping(false);
                  onChange({ name, picked: null });
                }}
              >
                {isSchool
                  ? t({
                      description:
                        "Takes the school's link off a person's education and keeps the name they entered.",
                      message: "Not this school",
                    })
                  : t({
                      description:
                        "Takes the company's link off a job and keeps the name the person entered.",
                      message: "Not this company",
                    })}
              </Button>
            </div>
          )}
          {brands.length > 0 && (
            <ListGroup variant="panel">
              {brands.map((brand) => (
                <ListRowButton
                  chevron={false}
                  key={brand.id}
                  onClick={() => {
                    setIsTyping(false);
                    onChange({ name: brand.name, picked: { id: brand.id, mark: brand } });
                  }}
                >
                  <ListRowLeading>
                    <BrandMark brand={brand} className="size-6" />
                  </ListRowLeading>
                  <ListRowContent>
                    <ListRowTitle>{brand.name}</ListRowTitle>
                    {brand.domain && <ListRowDescription>{brand.domain}</ListRowDescription>}
                  </ListRowContent>
                </ListRowButton>
              ))}
            </ListGroup>
          )}
        </>
      )}
    </LabeledField>
  );
}
