import { type SoundName } from "./sound-score";

/**
 * Written out one by one, because the bundler finds a file only by its literal path. That's what
 * lets every app that plays a sound serve it, with no copy in its `public` folder.
 */
export const SOUND_FILES: Record<SoundName, string> = {
  crack: new URL("../sounds/crack.wav", import.meta.url).href,
  done: new URL("../sounds/done.wav", import.meta.url).href,
  encore: new URL("../sounds/encore.wav", import.meta.url).href,
  fanfare: new URL("../sounds/fanfare.wav", import.meta.url).href,
  knock: new URL("../sounds/knock.wav", import.meta.url).href,
  level: new URL("../sounds/level.wav", import.meta.url).href,
  miss: new URL("../sounds/miss.wav", import.meta.url).href,
  mission: new URL("../sounds/mission.wav", import.meta.url).href,
  right: new URL("../sounds/right.wav", import.meta.url).href,
  select: new URL("../sounds/select.wav", import.meta.url).href,
  shatter: new URL("../sounds/shatter.wav", import.meta.url).href,
  theme: new URL("../sounds/theme.wav", import.meta.url).href,
};
