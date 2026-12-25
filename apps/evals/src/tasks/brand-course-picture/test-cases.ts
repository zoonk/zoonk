export type CoursePictureInput = {
  caseId: string;
  color: string;
  language: string;
  subject: string;
};

const RULES =
  "One real object photographed in a studio, filling about half the width, on one even backdrop of the color asked for. No room, no person, no second scene, no text or logo, and no screen with an interface.";

function toCase({ color, id, subject }: { color: string; id: string; subject: string }) {
  return {
    expectations: `${RULES} It shows: ${subject}.`,
    id,
    userInput: { caseId: id, color, language: "en", subject },
  };
}

export const TEST_CASES = [
  toCase({
    color: "#d6e5dd",
    id: "en-dirty-chain",
    subject: "a black, gritty bike chain over a clean rag",
  }),
  toCase({
    color: "#e3d2f3",
    id: "en-glazed-mug",
    subject: "a glazed mug stuck to a kiln shelf by a drip",
  }),
  toCase({
    color: "#f6dfd0",
    id: "en-phone-from-behind",
    subject: "a phone lying face down beside a paper bill",
  }),
  toCase({ color: "#ece9e4", id: "en-no-company-color", subject: "a half-cut loaf of rye bread" }),
];
