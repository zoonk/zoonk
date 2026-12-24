import "server-only";
import { getRegionName } from "@/lib/regions";
import { isCountryCode } from "@zoonk/utils/countries";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import { headers } from "next/headers";

/** Where somebody seems to be, to fill in a company's place before they check it. */
export async function getRequestPlace() {
  const request = await headers();
  const country = getRequestCountry(request);
  const region = request.get("x-vercel-ip-country-region");
  const city = request.get("x-vercel-ip-city");

  return {
    city: city ? decodeURIComponent(city) : null,
    country: isCountryCode(country) ? country : "US",
    region: getRegionName({ country, region }) ? region : null,
  };
}
