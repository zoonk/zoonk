"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { useState } from "react";
import { BrandMark } from "../../brands/brand-mark";
import { type FoundBrands } from "../../brands/find-brands-action";
import { LabeledField } from "./edit-sheet";
import { useFoundBrands } from "./use-found-brands";

type Mark = Pick<FoundBrands["brands"][number], "color" | "logo" | "name">;

export type PickedCompany = { id: string; mark: Mark | null } | null;

/** Where they worked: any name, and one of ours when it's picked, which its team can then confirm. */
export function CompanyField({
  label,
  limit,
  name,
  onChange,
  picked,
}: {
  label: string;
  limit: number;
  name: string;
  onChange: (value: { name: string; picked: PickedCompany }) => void;
  picked: PickedCompany;
}) {
  const [isTyping, setIsTyping] = useState(false);
  const { brands } = useFoundBrands(isTyping && !picked ? name : "");

  return (
    <LabeledField label={label} value={name}>
      {(field) => (
        <>
          <InputGroup>
            {picked?.mark && (
              <InputGroupAddon>
                <CompanyMark {...picked.mark} className="size-6" />
              </InputGroupAddon>
            )}
            <InputGroupInput
              autoComplete="off"
              {...field}
              maxLength={limit}
              onChange={(event) => {
                setIsTyping(true);
                onChange({ name: event.target.value, picked: null });
              }}
              value={name}
            />
          </InputGroup>
          {brands.length > 0 && (
            <ListGroup variant="panel">
              {brands.map((brand) => (
                <ListRowButton
                  chevron={false}
                  key={brand.id}
                  onClick={() =>
                    onChange({
                      name: brand.name,
                      picked: {
                        id: brand.id,
                        mark: { color: brand.color, logo: brand.logo, name: brand.name },
                      },
                    })
                  }
                >
                  <ListRowLeading>
                    <BrandMark brand={brand} className="size-6" />
                  </ListRowLeading>
                  <ListRowContent>
                    <ListRowTitle>{brand.name}</ListRowTitle>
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
