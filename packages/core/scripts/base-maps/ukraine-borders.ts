import { geoContains } from "d3-geo";
import { feature, mergeArcs } from "topojson-client";
import {
  type GeometryObject,
  type Objects,
  type MultiPolygon as TopoMultiPolygon,
  type Polygon as TopoPolygon,
  type Topology,
} from "topojson-specification";

/** A spot in the middle of Crimea. */
const CRIMEA_LONGITUDE = 34.3;
const CRIMEA_LATITUDE = 45.3;

type Area = TopoMultiPolygon | TopoPolygon;

function isArea(geometry: GeometryObject | undefined): geometry is Area {
  return geometry?.type === "MultiPolygon" || geometry?.type === "Polygon";
}

function readName({ properties }: GeometryObject): unknown {
  return properties && "name" in properties ? properties.name : null;
}

/**
 * Natural Earth draws who controls a place, so its Crimea is part of Russia. Our maps draw the
 * border the United Nations recognizes, which leaves it in Ukraine.
 */
export function withUkraineWhole(topology: Topology<Objects>): Topology<Objects> {
  const { countries } = topology.objects;

  if (countries?.type !== "GeometryCollection") {
    return topology;
  }

  const russia = countries.geometries.find((geometry) => readName(geometry) === "Russia");
  const ukraine = countries.geometries.find((geometry) => readName(geometry) === "Ukraine");

  if (russia?.type !== "MultiPolygon" || !isArea(ukraine)) {
    return topology;
  }

  const isCrimea = (arcs: number[][]) =>
    geoContains(feature(topology, { arcs, type: "Polygon" }), [CRIMEA_LONGITUDE, CRIMEA_LATITUDE]);

  const crimea = russia.arcs.filter((arcs) => isCrimea(arcs));
  const pieces = crimea.map((arcs): TopoPolygon => ({ arcs, type: "Polygon" }));
  const rest = russia.arcs.filter((arcs) => !crimea.includes(arcs));

  const geometries = countries.geometries.map((geometry) => {
    if (geometry === russia) {
      return { ...russia, arcs: rest };
    }

    return geometry === ukraine
      ? { ...ukraine, ...mergeArcs(topology, [ukraine, ...pieces]) }
      : geometry;
  });

  return { ...topology, objects: { ...topology.objects, countries: { ...countries, geometries } } };
}
