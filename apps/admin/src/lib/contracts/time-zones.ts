type LocaleWithZones = Intl.Locale & { getTimeZones?: () => string[] | undefined };

/** The zones a country keeps, for the one nobody can read from its name. */
export function listTimeZones(country: string): string[] {
  const locale: LocaleWithZones = new Intl.Locale("und", { region: country });
  const zones = locale.getTimeZones?.() ?? [];
  return zones.length > 0 ? zones : Intl.supportedValuesOf("timeZone");
}
