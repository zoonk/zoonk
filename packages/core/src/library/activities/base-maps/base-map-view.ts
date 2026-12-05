import { z } from "zod";
import { baseMapDrawingSchema } from "./base-map-drawing";
import { projectPlace } from "./base-map-projection";
import { loadBaseMap } from "./load-base-map";

export const baseMapGeometrySchema = baseMapDrawingSchema.omit({ projection: true });

export const baseMapViewSchema = z.object({
  baseMapId: z.string(),
  places: z.array(z.object({ id: z.string(), x: z.number(), y: z.number() })),
});

export async function getBaseMapGeometry(baseMapId: string) {
  const drawing = await loadBaseMap(baseMapId);

  if (!drawing) {
    return null;
  }

  const { projection: _projection, ...geometry } = drawing;
  return geometry;
}

export type BaseMapGeometry = z.infer<typeof baseMapGeometrySchema>;
export type BaseMapView = z.infer<typeof baseMapViewSchema>;

/**
 * The base map a map activity's places sit on, with each place projected onto it, so an app draws
 * it without its own copy of the drawings or their projections. Null for an unknown map.
 */
export async function getBaseMapView({
  baseMapId,
  places,
}: {
  baseMapId: string;
  places: readonly { id: string; latitude: number; longitude: number }[];
}): Promise<BaseMapView | null> {
  const drawing = await loadBaseMap(baseMapId);

  if (!drawing) {
    return null;
  }

  const { projection } = drawing;

  return {
    baseMapId,
    places: places.flatMap((place) => {
      const point = projectPlace(projection, place);
      return point ? [{ id: place.id, ...point }] : [];
    }),
  };
}
