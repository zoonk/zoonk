import { describe, expect, it } from "vitest";
import { validateFigure } from "./figure-template";

describe(validateFigure, () => {
  it("uses the reading's currency layout in drawn labels and their spoken descriptions", () => {
    const fields = {
      outputs: [{ formula: "2*n", id: "price", label: "Total", unit: "R$" }],
      shapes: {
        alt: "Folhas: 2 R$ cada",
        items: [
          {
            description: "Taxa fixa: 3 R$",
            kind: "text",
            size: "12",
            text: "Entrega: 6 R$",
            x: "10",
            y: "20",
          },
          { height: "20", kind: "rectangle", width: "10*n", x: "10", y: "40" },
        ],
      },
      variables: [{ initial: 1, label: "Folhas", max: 5, min: 1, name: "n", step: 1 }],
    };

    expect(validateFigure({ fields, form: "diagram", language: "pt" })).toMatchObject({
      content: {
        fields: {
          shapes: {
            alt: "Folhas: R$ 2 cada",
            items: [{ description: "Taxa fixa: R$ 3", text: "Entrega: R$ 6" }, { width: "10*n" }],
          },
        },
      },
    });
  });
});
