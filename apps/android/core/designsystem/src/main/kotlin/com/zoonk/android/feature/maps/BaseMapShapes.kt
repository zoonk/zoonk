package com.zoonk.android.feature.maps

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/** The app's base-map drawings; null where none are provided, so a map figure shows its list. */
val LocalBaseMaps = staticCompositionLocalOf<BaseMaps?> { null }

/** Where [crop] of a drawing sits in a frame of [size]: scaled to fit whole and centered, as SVG's `xMidYMid meet`. */
class MapFit(
    val crop: MapBox,
    size: Size,
) {
    val zoom: Float = min(size.width / crop.width.toFloat(), size.height / crop.height.toFloat()).coerceAtLeast(0f)
    private val left = (size.width - crop.width.toFloat() * zoom) / 2
    private val top = (size.height - crop.height.toFloat() * zoom) / 2

    fun toFrame(point: MapPoint) = Offset(left + ((point.x - crop.x) * zoom).toFloat(), top + ((point.y - crop.y) * zoom).toFloat())

    fun toMap(offset: Offset) = MapPoint(crop.x + (offset.x - left) / zoom, crop.y + (offset.y - top) / zoom)

    fun toFrame(box: MapBox): MapBox {
        val start = toFrame(MapPoint(box.x, box.y))
        return MapBox(start.x.toDouble(), start.y.toDouble(), box.width * zoom, box.height * zoom)
    }
}

/**
 * Main's `MapShapes`: [fit]'s part of a base map, its sea when [sea] is given and the drawing has one,
 * each region filled as [fill] says (null leaves it off) with borders [border] wide in
 * [borderColor], then [over] in the drawing's units (its zoom given), then the boxes around its
 * insets, such as Alaska's and Hawaii's. Lines keep their width at any zoom. Every map draws through it.
 */
fun DrawScope.drawBaseMap(
    map: BaseMap,
    fit: MapFit,
    fill: (MapRegion) -> Color?,
    borderColor: Color,
    insetColor: Color? = null,
    border: Dp = 0.75.dp,
    sea: Color? = null,
    over: DrawScope.(zoom: Float) -> Unit = {},
) {
    val zoom = fit.zoom
    if (zoom <= 0f) return
    val origin = fit.toFrame(MapPoint(fit.crop.x, fit.crop.y))
    withTransform({
        translate(origin.x - (fit.crop.x * zoom).toFloat(), origin.y - (fit.crop.y * zoom).toFloat())
        scale(zoom, zoom, Offset.Zero)
    }) {
        if (sea != null) map.sphere?.let { drawPath(it, sea) }
        val line = Stroke(border.toPx() / zoom, join = StrokeJoin.Round)
        map.regions.forEach { region ->
            val color = fill(region) ?: return@forEach
            drawPath(region.path, color)
            drawPath(region.path, borderColor, style = line)
        }
        over(zoom)
        if (insetColor != null) {
            val frame = Stroke(1.dp.toPx() / zoom)
            map.drawing.insets.forEach {
                drawRect(insetColor, Offset(it.x.toFloat(), it.y.toFloat()), Size(it.width.toFloat(), it.height.toFloat()), style = frame)
            }
        }
    }
}

/**
 * Main's `pickMapRegion`: the listed region under the finger ([hitId]) wins; otherwise the nearest
 * listed region too small to hit (under [SMALL_REGION] on screen) whose center is within
 * [NEAR_TAP] of the tap, so Hawaii or the Federal District can be tapped without zooming; never an
 * arbitrary neighbor. [regions] are the listed regions' boxes in the frame's pixels; [density] reads the limits.
 */
fun pickMapRegion(
    hitId: String?,
    point: Offset,
    regions: List<Pair<String, MapBox>>,
    density: Density,
): String? {
    if (hitId != null && regions.any { it.first == hitId }) return hitId
    val small = with(density) { SMALL_REGION.toPx() }
    val near = with(density) { NEAR_TAP.toPx() }
    return regions
        .filter { (_, box) -> max(box.width, box.height) < small }
        .map { (id, box) -> id to hypot(box.x + box.width / 2 - point.x, box.y + box.height / 2 - point.y) }
        .filter { it.second <= near }
        .minByOrNull { it.second }
        ?.first
}

/** The listed region ([listed] ids) a tap at [tap] in a frame laid out by [fit] picks, under [pickMapRegion]'s rule. */
fun BaseMap.regionAtTap(
    fit: MapFit,
    tap: Offset,
    listed: Set<String>,
    density: Density,
): String? =
    pickMapRegion(
        regionAt(fit.toMap(tap))?.id,
        tap,
        regions.filter { it.id in listed }.map { it.id to fit.toFrame(it.box) },
        density,
    )

private val SMALL_REGION = 24.dp
private val NEAR_TAP = 22.dp
