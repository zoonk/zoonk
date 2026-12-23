"use client";

import { Eyebrow } from "../_components/eyebrow";
import { StepDetail, StepHeader, StepTitle } from "../_components/step-card";

export function IntroHeading({
  detail,
  eyebrow,
  title,
}: {
  detail?: string | null;
  eyebrow?: string | null;
  title: string;
}) {
  return (
    <StepHeader>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <StepTitle>{title}</StepTitle>
      {detail && <StepDetail>{detail}</StepDetail>}
    </StepHeader>
  );
}
