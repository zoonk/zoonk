import { explanationStep, inlineImage, teachingStep } from "../preview/preview-steps";

export function check(question: string) {
  const step = teachingStep("check");
  return { ...step, content: { ...step.content, question } };
}

export function pictured({ alt, text, title }: { alt: string; text: string; title: string }) {
  return {
    ...explanationStep({ image: { alt, prompt: alt }, text, title }),
    image: inlineImage({ alt }),
  };
}
