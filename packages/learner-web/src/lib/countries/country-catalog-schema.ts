import { countryPickerChoiceSchema } from "@zoonk/core/goals/country-contract";
import { z } from "zod";

export const countryCatalogSchema = z.object({ countries: z.array(countryPickerChoiceSchema) });
