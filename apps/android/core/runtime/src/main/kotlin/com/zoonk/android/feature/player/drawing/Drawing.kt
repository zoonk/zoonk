package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import com.zoonk.api.models.DrawingArea
import com.zoonk.api.models.DrawingMove
import com.zoonk.api.models.DrawingMoveDragStopsInner
import com.zoonk.api.models.DrawingShape
import com.zoonk.api.models.DrawingShapeBox
import com.zoonk.api.models.DrawingShapeBoxClip
import com.zoonk.api.models.DrawingShapeBoxPivot
import com.zoonk.api.models.DrawingShapeImage
import com.zoonk.api.models.DrawingShapePath
import com.zoonk.api.models.DrawingShapeText
import com.zoonk.api.models.LessonDrawing
import com.zoonk.api.models.LessonDrawingColorsInner
import com.zoonk.api.models.LessonDrawingPicturesInnerSpotsInner
import com.zoonk.api.models.LessonDrawingPlacesInner
import com.zoonk.api.models.LessonDrawingPlacesInnerFilmInner
import com.zoonk.api.models.LessonIcon
import java.util.UUID

typealias DrawingPlace = LessonDrawingPlacesInner
typealias DrawingFrame = LessonDrawingPlacesInnerFilmInner
typealias DrawingSound = LessonDrawingPlacesInnerFilmInner.Sound

/** What a finger can touch in a picture: the move it makes, where it is and its corners. */
@Immutable
data class Spot(
    val area: Rect,
    val round: Float,
)

/** The drawing a lesson teaches on, read from the API: every picture it can show, and which touch leads where. */
@Immutable
class Drawing private constructor(
    private val source: LessonDrawing,
) {
    val id: UUID get() = source.id
    val size = Size(source.width.toFloat(), source.height.toFloat())
    val icons: Map<String, LessonIcon?> get() = source.icons
    val places: List<DrawingPlace> get() = source.places

    /** The icons its shapes show, each once. */
    val shownIcons: List<String> =
        source.shapes.mapNotNull { (it as? DrawingShape.DrawingShapeImageValue)?.value?.icon }.distinct()

    private val touchable = source.places.flatMapTo(HashSet()) { place -> place.moves.map { it.id } }
    private val day = Look(dark = false)
    private val night = Look(dark = true)
    private val spots = source.pictures.map { picture -> picture.spots.associate { it.id to it.toSpot() } }

    /** Without [isTouched] it's only looked at, so nothing on it looks like it answers a finger. */
    fun picture(
        index: Int,
        dark: Boolean,
        isTouched: Boolean = true,
    ): List<DrawnShape> = (if (dark) night else day).run { if (isTouched) picture(index) else plainPicture(index) }

    fun spots(picture: Int): Map<String, Spot> = spots[picture]

    /** What a place shows once its film has run. */
    fun ending(place: Int): Int = places[place].run { film.lastOrNull()?.picture ?: picture }.toInt()

    /** Its shapes in one theme's colors, each read once, when a picture first shows it. */
    private inner class Look(
        private val dark: Boolean,
    ) {
        private val shapes = arrayOfNulls<DrawnShape>(source.shapes.size)
        private val pictures = arrayOfNulls<List<DrawnShape>>(source.pictures.size)
        private val plain = arrayOfNulls<List<DrawnShape>>(source.pictures.size)

        fun picture(index: Int): List<DrawnShape> =
            pictures[index] ?: source.pictures[index]
                .shapes
                .map { shape(it.toInt()) }
                .also { pictures[index] = it }

        fun plainPicture(index: Int): List<DrawnShape> = plain[index] ?: picture(index).toPlain(touchable).also { plain[index] = it }

        private fun shape(index: Int): DrawnShape =
            shapes[index] ?: source.shapes[index]
                .toDrawn(color = { source.colors[it.toInt()].shown(dark) }, isPage = { source.colors[it.toInt()].isPage })
                .also { shapes[index] = it }
    }

    companion object {
        /** Null for a drawing with a shape, a move or a way to draw one newer than this build, which it would draw as something else. */
        fun read(source: LessonDrawing): Drawing? =
            Drawing(source).takeIf {
                source.shapes.all { it.isKnown } &&
                    source.places.all { place -> place.moves.none { it is DrawingMove.DrawingMoveUnknownValue } }
            }
    }
}

/** Whether its film shows anything but the picture it starts from. */
val DrawingPlace.changes: Boolean get() = film.any { it.picture != picture }

val DrawingPlace.filmMillis: Int get() = film.sumOf { it.millis }

val DrawingFrame.millis: Int get() = ms.toInt().coerceAtLeast(ONE_FRAME)

val DrawingMove.id: String
    get() =
        when (this) {
            is DrawingMove.DrawingMoveTapValue -> value.id
            is DrawingMove.DrawingMoveDragValue -> value.id
            is DrawingMove.DrawingMoveUnknownValue -> ""
        }

/** Every place a dragged thing can be let go at, in order along its way; null for what's tapped. */
val DrawingMove.stops: List<DrawingMoveDragStopsInner>? get() = (this as? DrawingMove.DrawingMoveDragValue)?.value?.stops

fun DrawingArea.toRect() = Rect(Offset(x.toFloat(), y.toFloat()), Size(width.toFloat(), height.toFloat()))

private const val ONE_FRAME = 16

private fun LessonDrawingPicturesInnerSpotsInner.toSpot() =
    Spot(Rect(Offset(x.toFloat(), y.toFloat()), Size(width.toFloat(), height.toFloat())), round.toFloat())

private val DrawingShape.isKnown: Boolean
    get() =
        when (this) {
            is DrawingShape.DrawingShapeUnknownValue -> {
                false
            }

            is DrawingShape.DrawingShapeBoxValue -> {
                value.cap != DrawingShapeBox.Cap.UNKNOWN_DEFAULT_OPEN_API && value.join != DrawingShapeBox.Join.UNKNOWN_DEFAULT_OPEN_API
            }

            is DrawingShape.DrawingShapeImageValue -> {
                true
            }

            is DrawingShape.DrawingShapePathValue -> {
                value.cap != DrawingShapePath.Cap.UNKNOWN_DEFAULT_OPEN_API && value.join != DrawingShapePath.Join.UNKNOWN_DEFAULT_OPEN_API
            }

            is DrawingShape.DrawingShapeTextValue -> {
                value.anchor != DrawingShapeText.Anchor.UNKNOWN_DEFAULT_OPEN_API &&
                    value.font != DrawingShapeText.Font.UNKNOWN_DEFAULT_OPEN_API
            }
        }

/** The API writes `#rrggbbaa`; a color it leaves out draws nothing. */
private fun LessonDrawingColorsInner.shown(dark: Boolean): Color? {
    val hex = (if (dark) night else day)?.removePrefix("#")?.toLongOrNull(HEX) ?: return null
    return Color(((hex and ALPHA) shl COLOR_BITS or (hex shr ALPHA_BITS)).toInt())
}

/** The page's own color, which by day is white. */
private val LessonDrawingColorsInner.isPage: Boolean
    get() = shown(dark = false)?.let { it.alpha == 1f && minOf(it.red, it.green, it.blue) >= WHITE } == true

private const val WHITE = 250 / 255f
private const val HEX = 16
private const val ALPHA = 0xFFL
private const val ALPHA_BITS = 8
private const val COLOR_BITS = 24

private fun DrawingShape.toDrawn(
    color: (Long) -> Color?,
    isPage: (Long) -> Boolean,
): DrawnShape =
    when (this) {
        is DrawingShape.DrawingShapeBoxValue -> {
            val area = areaOf(value.x, value.y, value.width, value.height)
            DrawnShape.Box(
                id = value.id,
                detail = value.detail == true,
                frame = frameOf(value.opacity, value.turn, value.pivot, value.clip),
                area = area,
                corners = value.corners?.map(Double::toFloat) ?: List(CORNERS) { value.round?.toFloat() ?: 0f },
                fill = value.fill?.let(color),
                line =
                    lineOf(
                        value.stroke?.let(color),
                        value.strokeWidth,
                        value.dash,
                        value.cap?.let { if (it == DrawingShapeBox.Cap.ROUND) LineCap.Round else LineCap.Square },
                        value.join?.let { if (it == DrawingShapeBox.Join.ROUND) LineJoin.Round else LineJoin.Bevel },
                    ),
                isPage = value.fill?.let(isPage) == true,
            )
        }

        is DrawingShape.DrawingShapePathValue -> {
            DrawnShape.Outline(
                id = value.id,
                detail = value.detail == true,
                frame = frameOf(value.opacity, value.turn, value.pivot, value.clip),
                steps = OutlineSteps.read(value.outline),
                fill = value.fill?.let(color),
                line =
                    lineOf(
                        value.stroke?.let(color),
                        value.strokeWidth,
                        value.dash,
                        value.cap?.let { if (it == DrawingShapePath.Cap.ROUND) LineCap.Round else LineCap.Square },
                        value.join?.let { if (it == DrawingShapePath.Join.ROUND) LineJoin.Round else LineJoin.Bevel },
                    ),
            )
        }

        is DrawingShape.DrawingShapeImageValue -> {
            value.toDrawn()
        }

        is DrawingShape.DrawingShapeTextValue -> {
            value.toDrawn(color)
        }

        is DrawingShape.DrawingShapeUnknownValue -> {
            error("Drawing.read leaves out a drawing with a shape it doesn't know")
        }
    }

private fun DrawingShapeImage.toDrawn() =
    DrawnShape.Image(
        id = id,
        detail = detail == true,
        frame = frameOf(opacity, turn, pivot, clip),
        area = areaOf(x, y, width, height),
        icon = icon,
        gray = gray == true,
    )

private fun DrawingShapeText.toDrawn(color: (Long) -> Color?) =
    DrawnShape.Words(
        id = id,
        detail = detail == true,
        frame = frameOf(opacity, turn, pivot, clip),
        text = text,
        left = x.toFloat(),
        baseline = y.toFloat(),
        width = width.toFloat(),
        size = propertySize.toFloat(),
        weight = weight.toInt(),
        face =
            when (font) {
                DrawingShapeText.Font.MONO -> WordsFace.Mono
                DrawingShapeText.Font.SERIF -> WordsFace.Serif
                else -> WordsFace.Text
            },
        anchor =
            when (anchor) {
                DrawingShapeText.Anchor.MIDDLE -> CENTERED
                DrawingShapeText.Anchor.END -> AT_THE_END
                else -> AT_THE_START
            },
        underline = underline == true,
        color = color(this.color),
        halo = halo?.let { halo -> color(halo.color)?.let { DrawnLine(it, halo.width.toFloat(), join = LineJoin.Round) } },
    )

private const val CORNERS = 4
private const val AT_THE_START = 0f
private const val CENTERED = 0.5f
private const val AT_THE_END = 1f

private fun areaOf(
    x: Double,
    y: Double,
    width: Double,
    height: Double,
) = Rect(Offset(x.toFloat(), y.toFloat()), Size(width.toFloat(), height.toFloat()))

private fun frameOf(
    opacity: Double?,
    turn: Double?,
    pivot: DrawingShapeBoxPivot?,
    clip: DrawingShapeBoxClip?,
) = ShapeFrame(
    opacity = opacity?.toFloat() ?: 1f,
    turn = turn?.toFloat() ?: 0f,
    pivot = pivot?.let { Offset(it.x.toFloat(), it.y.toFloat()) },
    clip = clip?.let { Spot(areaOf(it.x, it.y, it.width, it.height), it.round?.toFloat() ?: 0f) },
)

private fun lineOf(
    color: Color?,
    width: Double?,
    dash: List<Double>?,
    cap: LineCap?,
    join: LineJoin?,
) = color?.let { DrawnLine(it, width?.toFloat() ?: 1f, dash?.map(Double::toFloat), cap ?: LineCap.Butt, join ?: LineJoin.Miter) }
