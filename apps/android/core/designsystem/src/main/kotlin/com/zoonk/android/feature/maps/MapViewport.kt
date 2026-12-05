package com.zoonk.android.feature.maps

import kotlin.math.max
import kotlin.math.min

/**
 * Main's `fitViewport`: the part of the map that frames every point with room around it, no closer
 * than the map's detail allows, in a shape between wide and about square ([maxAspect] keeps it short
 * enough for the screen), and never past the map's edges. [spread] is the share of the points' span
 * added around them: pins need room to spread apart, regions only a margin.
 */
fun fitViewport(
    mapWidth: Double,
    mapHeight: Double,
    maxZoom: Double,
    points: List<MapPoint>,
    maxAspect: Double = MAP_MAX_ASPECT,
    minAspect: Double? = null,
    spread: Double = SPREAD_PADDING,
): MapBox {
    if (points.isEmpty()) return MapBox(0.0, 0.0, mapWidth, mapHeight)

    val left = points.minOf { it.x }
    val right = points.maxOf { it.x }
    val top = points.minOf { it.y }
    val bottom = points.maxOf { it.y }
    val edge = max(mapWidth, mapHeight) * EDGE_PADDING
    val wanted =
        withAspect(
            width = max((right - left) * (1 + spread) + edge * 2, mapWidth / maxZoom),
            height = max((bottom - top) * (1 + spread) + edge * 2, mapHeight / maxZoom),
            maxAspect = min(maxAspect, MAP_MAX_ASPECT),
            wantedMinAspect = minAspect ?: MIN_ASPECT,
        )
    val width = min(wanted.first, mapWidth)
    val height = min(wanted.second, mapHeight)

    return MapBox(
        x = ((left + right) / 2 - width / 2).coerceIn(0.0, mapWidth - width),
        y = ((top + bottom) / 2 - height / 2).coerceIn(0.0, mapHeight - height),
        width = width,
        height = height,
    )
}

private fun withAspect(
    width: Double,
    height: Double,
    maxAspect: Double,
    wantedMinAspect: Double = MIN_ASPECT,
): Pair<Double, Double> {
    val aspect = height / width
    val minAspect = min(wantedMinAspect, maxAspect)
    return when {
        aspect > maxAspect -> height / maxAspect to height
        aspect < minAspect -> width to width * minAspect
        else -> width to height
    }
}

private const val MIN_ASPECT = 0.62
const val MAP_MAX_ASPECT = 1.05
private const val SPREAD_PADDING = 0.6
private const val EDGE_PADDING = 0.06
