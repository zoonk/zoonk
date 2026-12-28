import { z } from "zod";
import { pageAddressSchema } from "../public/contract";

export const ownShareSchema = z
  .object({
    address: pageAddressSchema.meta({
      description: "Their own address while they subscribe, and otherwise their page on Zoonk",
    }),
    code: z
      .array(z.string())
      .meta({
        description:
          "The QR code of `address`: a line for each row of squares, `1` for a dark one and `0` for a light one, with no margin. It still reads with up to a tenth of it covered in the middle",
      }),
  })
  .meta({ id: "OwnShare" });

export type OwnShare = z.infer<typeof ownShareSchema>;
