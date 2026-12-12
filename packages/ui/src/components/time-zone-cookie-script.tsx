import { InlineScript } from "@zoonk/ui/components/inline-script";
import { TIME_ZONE_COOKIE } from "@zoonk/utils/time-zone";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** A direct visit can still have the zone from before a flight. Correct it before showing a dated page. */
export function TimeZoneCookieScript({ refreshPaths }: { refreshPaths?: string[] }) {
  const paths = JSON.stringify(refreshPaths ?? []).replaceAll("<", String.raw`\u003c`);

  const script = `(()=>{
    const write=()=>{
      const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
      const cookie=${JSON.stringify(`${TIME_ZONE_COOKIE}=`)}+zone;
      const current=()=>document.cookie.split("; ").includes(cookie);
      if(!zone||current())return false;
      document.cookie=cookie+";path=/;max-age=${ONE_YEAR_SECONDS};samesite=lax"+(location.protocol==="https:"?";secure":"");
      return current();
    };
    if(write()&&${paths}.some(path=>location.pathname.endsWith(path)))location.reload();
    document.addEventListener("visibilitychange",write);
  })()`;

  return <InlineScript script={script} />;
}
