import { Scene } from "@zoonk/ui/components/poster";
import { Piece } from "./poster-art";

/** The lessons' drawings that lie around the home page's first words. */
export function HomeHeroPieces() {
  return (
    <Scene height={940} phone={250} width={1440}>
      <Piece eager at={[-92, 130, 330, -12]} name="drawingOffside" phone={[-60, 24, 170, -12]} />
      <Piece eager at={[-50, 460, 310, 8]} name="notation" phone={null} />
      <Piece eager at={[70, 680, 300, -7]} name="drawingLock" phone={[-60, 144, 190, 8]} />
      <Piece eager at={[1192, 120, 330, 10]} name="drawingPerspective" phone={[270, 24, 180, 11]} />
      <Piece eager at={[1200, 380, 290, -8]} name="drawingWaves" phone={[272, 134, 150, -8]} />
    </Scene>
  );
}
