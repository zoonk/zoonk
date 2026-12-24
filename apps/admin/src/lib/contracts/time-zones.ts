type LocaleWithZones = Intl.Locale & { getTimeZones?: () => string[] | undefined };

export function listTimeZones(country: string): string[] {
  const locale: LocaleWithZones = new Intl.Locale("und", { region: country });
  const zones = locale.getTimeZones?.() ?? [];
  return zones.length > 0 ? zones : Intl.supportedValuesOf("timeZone");
}
