import { Scene } from "@zoonk/ui/components/poster";
import { Cast, Mark, Piece } from "./pieces";

/** What lies around the first screen's words. */
export function HeroPieces() {
  return (
    <Scene height={940} phone={330} width={1440}>
      <Piece at={[-60, 190, 300, -9]} eager name="roastery" phone={[-70, 40, 190, -9]} />
      <Piece at={[1200, 170, 300, 9]} eager name="robots" phone={[270, 30, 190, 9]} />
      <Mark at={[1120, 700, 120, 9]} company="bikes" layer={4} phone={null} />
      <Mark at={[1050, 545, 104, -10]} company="booking" layer={4} phone={null} />
      <Cast at={[270, 640, 190, -6]} eager layer={5} name="zu-cheer" phone={[128, 60, 140, 0]} />
    </Scene>
  );
}
