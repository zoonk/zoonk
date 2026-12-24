/** Places inside a country with laws of their own that a company there has to know. Names as people write them. */
const US_STATES = {
  AK: "Alaska",
  AL: "Alabama",
  AR: "Arkansas",
  AZ: "Arizona",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DC: "District of Columbia",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  IA: "Iowa",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  MA: "Massachusetts",
  MD: "Maryland",
  ME: "Maine",
  MI: "Michigan",
  MN: "Minnesota",
  MO: "Missouri",
  MS: "Mississippi",
  MT: "Montana",
  NC: "North Carolina",
  ND: "North Dakota",
  NE: "Nebraska",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NV: "Nevada",
  NY: "New York",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VA: "Virginia",
  VT: "Vermont",
  WA: "Washington",
  WI: "Wisconsin",
  WV: "West Virginia",
  WY: "Wyoming",
};

const UK_NATIONS = { ENG: "England", NIR: "Northern Ireland", SCT: "Scotland", WLS: "Wales" };

const REGIONS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  GB: UK_NATIONS,
  US: US_STATES,
};

/** By name. Empty where the whole country has the same laws for what we teach. */
export function listRegions(country: string): { code: string; name: string }[] {
  return Object.entries(REGIONS[country] ?? {})
    .map(([code, name]) => ({ code, name }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export function getRegionName({
  country,
  region,
}: {
  country: string;
  region: string | null;
}): string | null {
  return region ? (REGIONS[country]?.[region] ?? null) : null;
}
