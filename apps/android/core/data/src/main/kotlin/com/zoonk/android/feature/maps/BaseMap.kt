package com.zoonk.android.feature.maps

import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.vector.PathParser
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

data class MapPoint(
    val x: Double,
    val y: Double,
)

@Serializable
data class MapBox(
    val x: Double,
    val y: Double,
    val width: Double,
    val height: Double,
) {
    val corners: List<MapPoint> get() = listOf(MapPoint(x, y), MapPoint(x + width, y + height))
}

@Serializable
enum class RegionTone {
    @SerialName("context")
    Context,

    @SerialName("focus")
    Focus,

    @SerialName("groupA")
    GroupA,

    @SerialName("groupB")
    GroupB,

    @SerialName("groupC")
    GroupC,
}

/** A region's shape as the API sends it: SVG path data, with [box] around its largest piece. */
@Serializable
data class BaseMapRegion(
    val id: String,
    val name: String,
    val path: String,
    val tone: RegionTone,
    val box: MapBox,
)

@Serializable
data class BaseMapStreet(
    val name: String,
    val path: String,
)

@Serializable
enum class LabelKind {
    @SerialName("region")
    Region,

    @SerialName("street")
    Street,
}

@Serializable
data class BaseMapLabel(
    val text: String,
    val key: String? = null,
    val kind: LabelKind,
    val x: Double,
    val y: Double,
    val angle: Double,
)

@Serializable
data class BaseMapLegendItem(
    val key: String,
    val tone: RegionTone,
)

/** The API's `BaseMapGeometry`: one base map's drawing in its own units, shared by every map that sits on it. */
@Serializable
data class BaseMapDrawing(
    val width: Double,
    val height: Double,
    val maxZoom: Double,
    val regions: List<BaseMapRegion>,
    val streets: List<BaseMapStreet>,
    val insets: List<MapBox>,
    val labels: List<BaseMapLabel>,
    val legend: List<BaseMapLegendItem>,
    val sphere: String? = null,
)

/** A region ready to draw and to hit: its parsed [path] and the rings a tap is tested against. */
class MapRegion(
    val id: String,
    val name: String,
    val tone: RegionTone,
    val box: MapBox,
    val path: Path,
    private val rings: List<DoubleArray>,
) {
    /** Even-odd, as the path fills: a point in a hole (a lake, an enclave) is outside. */
    fun contains(point: MapPoint): Boolean =
        rings.count { ring ->
            var inside = false
            var previous = ring.size - 2
            for (at in 0 until ring.size step 2) {
                val (x, y) = ring[at] to ring[at + 1]
                val (px, py) = ring[previous] to ring[previous + 1]
                if ((y > point.y) != (py > point.y) && point.x < (px - x) * (point.y - y) / (py - y) + x) inside = !inside
                previous = at
            }
            inside
        } % 2 == 1
}

/** A drawing with its paths parsed once, ready to draw at any size. */
class BaseMap(
    val drawing: BaseMapDrawing,
) {
    val sphere: Path? = drawing.sphere?.let(::toPath)
    val regions: List<MapRegion> =
        drawing.regions.map { MapRegion(it.id, it.name, it.tone, it.box, toPath(it.path), polygonRings(it.path)) }
    val streets: List<Path> = drawing.streets.map { toPath(it.path) }

    /** The region whose shape holds [point], in the drawing's units. */
    fun regionAt(point: MapPoint): MapRegion? = regions.lastOrNull { it.contains(point) }
}

private fun toPath(svg: String): Path = PathParser().parsePathString(svg).toPath()

/**
 * The polygons of a drawing's path data, which the drawings write only as absolute moves, lines and
 * closes (`M x,y L x,y … Z`), each ring as alternating x and y.
 */
internal fun polygonRings(svg: String): List<DoubleArray> {
    val rings = mutableListOf<DoubleArray>()
    var ring = mutableListOf<Double>()

    fun close() {
        if (ring.size >= 6) rings += ring.toDoubleArray()
        ring = mutableListOf()
    }

    PATH_TOKEN.findAll(svg).forEach { token ->
        when (val value = token.value) {
            "M" -> close()
            "Z", "z" -> close()
            "L" -> Unit
            else -> value.toDoubleOrNull()?.let { ring += it }
        }
    }
    close()
    return rings
}

private val PATH_TOKEN = Regex("[MLZz]|-?\\d*\\.?\\d+(?:e-?\\d+)?")
