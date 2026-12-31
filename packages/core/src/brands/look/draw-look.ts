import { type CompanyLook, type FontFile, type FontMetrics, type LookFace } from "./look-contract";

/** A typeface as a page asks for it. Where its files are kept never leaves the server. */
export type CompanyFont = {
  files: Pick<FontFile, "format" | "letters" | "weights">[];
  id: string;
  metrics: FontMetrics;
  name: string;
};

/** What a page of the company asks its own address for. */
const getFontPath = ({ file, fontId }: { file: number; fontId: string }) =>
  `/look/${fontId}/${file}`;

function drawFace<Face extends LookFace>(face: Face, fonts: readonly CompanyFont[]) {
  const { fontId, ...style } = face;
  const found = fonts.find(({ id }) => id === fontId);

  const font = found && {
    files: found.files.map((file, index) => ({
      ...file,
      url: getFontPath({ file: index, fontId: found.id }),
    })),
    metrics: found.metrics,
  };

  return { ...style, font: font ?? null };
}

/** The look with its typefaces' files, for the page's stylesheet and for a sample of it. */
export function drawLook({ fonts, look }: { fonts: readonly CompanyFont[]; look: CompanyLook }) {
  return { ...look, text: drawFace(look.text, fonts), title: drawFace(look.title, fonts) };
}
