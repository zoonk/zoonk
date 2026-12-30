"use client";

import { type ComponentProps } from "react";
import { QuestionBlockBody } from "./question-block-body";
import { QuestionBlockFrame } from "./question-block-frame";

export type QuestionBlockProps = Omit<ComponentProps<typeof QuestionBlockFrame>, "Body">;

export function QuestionBlock(props: QuestionBlockProps) {
  return <QuestionBlockFrame {...props} Body={QuestionBlockBody} />;
}
