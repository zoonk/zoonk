package com.zoonk.android.feature.player.drawing

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.systemGestureExclusion
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.audio.LocalLessonSounds
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.DrawingArea
import com.zoonk.api.models.DrawingMove
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/** Something in a finger's hand: how far [at] along its stops it is, such as 2.4. */
private data class Held(
    val move: DrawingMove,
    val at: Float,
)

/**
 * A lesson's drawing at [show], sliding into each new place and playing its film. [moves] are what a finger can do to it now:
 * something tapped is a button, and something dragged goes along its stops and settles on the nearest one, and with [showsHand] a hand
 * does it first. Without [isTouched] it's only looked at, so nothing on it looks like it answers a finger. [marks] are the ids of the
 * words to highlight on it, [look] is the part this screen is about, and [panel] is the color it's drawn over. [name] is what the screen
 * says of it, for TalkBack while the drawing's own words would tell what comes out.
 */
@Composable
fun DrawingBoard(
    drawing: Drawing,
    show: DrawingShow,
    panel: Color,
    name: String,
    modifier: Modifier = Modifier,
    isTouched: Boolean = false,
    showsHand: Boolean = false,
    marks: List<String> = emptyList(),
    look: DrawingArea? = null,
    moves: List<DrawingMove> = emptyList(),
    onMove: (place: Int) -> Unit = {},
) {
    val dark = isDark()
    val still = animationsOff()
    val ink = rememberDrawingInk(drawing)
    val tone = rememberDrawingTone()
    val motion = remember(drawing) { DrawingMotion(drawing.picture(drawing.settled(show), dark, isTouched)) }
    var held by remember(drawing) { mutableStateOf<Held?>(null) }
    var isShown by remember(drawing) { mutableStateOf(false) }

    LaunchedEffect(drawing, dark, show, held == null) {
        val opens = !isShown
        isShown = true
        if (held != null) return@LaunchedEffect
        val place = drawing.places[show.place]
        val hasFilm = place.film.isNotEmpty()
        val plays = show.run == DrawingRun.Running && hasFilm
        val steps = drawing.steps(show, dark, isTouched)
        if (still || (opens && !plays) || (show.run == DrawingRun.Done && hasFilm)) {
            motion.show(steps.last().shapes)
        } else {
            motion.play(steps, if (plays) drawing.picture(place.picture.toInt(), dark, isTouched) else motion.shapes, tone)
        }
    }

    val place = drawing.places[show.place]
    val spots = drawing.touchSpots(show)
    val (drags, taps) = moves.partition { it.stops != null }
    val hints =
        remember(drawing, dark, show, taps) {
            val shapes = drawing.picture(drawing.settled(show), dark)
            if (show.run == DrawingRun.Idle) tapHints(taps, spots, shapes) else TapHints.None
        }
    val hinted = show.run == DrawingRun.Idle && moves.isNotEmpty() && !still
    val nudge = rememberNudge(hinted, moves.map { it.id }, repeats = hints.nodding.isNotEmpty())
    val dragged =
        if (show.run == DrawingRun.Done) {
            emptyList()
        } else {
            drags.map { move ->
                val holding = held?.takeIf { it.move.id == move.id }
                dragHint(
                    stops = drawing.wayOf(move),
                    at = holding?.at ?: drawing.placeOf(move, show, spots),
                    thing = spots[move.id]?.area,
                    knob = knobOf(drawing.picture(place.picture.toInt(), dark), move.id, spots[move.id]),
                    held = holding != null,
                )
            }
        }
    val hand =
        if (showsHand && held == null && show.run == DrawingRun.Idle) {
            drags.firstOrNull()?.let { dragHand(drawing.wayOf(it), drawing.placeOf(it, show, spots), dragged.first().grip) }
                ?: tapHand(taps.mapNotNull { spots[it.id]?.area?.center }, still)
        } else {
            null
        }
    val faded = remember(drawing, look) { look?.let { fadedAround(it.toRect(), drawing.size) } }
    val accent = MaterialTheme.zoonk.vizAccent
    val arrow = MaterialTheme.colorScheme.background
    val highlight = MaterialTheme.zoonk.warning.copy(alpha = HIGHLIGHT)

    Box(modifier.widthIn(max = WIDEST).fillMaxWidth().aspectRatio(drawing.size.width / drawing.size.height)) {
        Canvas(
            Modifier.fillMaxSize().semantics {
                role = Role.Image
                contentDescription = drawing.label(show) ?: name
                liveRegion = LiveRegionMode.Polite
            },
        ) {
            inDrawing(Rect(Offset.Zero, drawing.size)) { scale ->
                val shapes = motion.shapes
                val (over, under) = shapes.partition(hints::crosses)
                shapes.forEach { if (it is DrawnShape.Words && it.id in marks) drawHighlight(it, highlight) }
                under.forEach { shape ->
                    val lift = if (shape.owner in hints.nodding) nodAt(nudge()) else 0f
                    translate(0f, lift) { with(ink) { draw(shape, scale) } }
                }
                hints.rings.forEach { drawRing(it, accent, panel, pulseAt(nudge() - RING_WAITS, RING_BREATH)) }
                over.forEach { shape ->
                    val clear = (shape as DrawnShape.Words).copy(halo = shape.halo ?: DrawnLine(panel, WORDS_CLEARANCE))
                    with(ink) { draw(clear, scale) }
                }
                faded?.let { drawPath(it, panel, FADED) }
                dragged.forEach { hint ->
                    with(hint) { draw(accent, panel, arrow, ARROW_GOES * pulseAt(nudge() - ARROW_WAITS, ARROW_NOD)) }
                }
            }
        }
        if (hand != null) DrawingHand(hand, drawing.size, still)
        taps.forEach { move ->
            key(move.id) {
                TapTarget(move as DrawingMove.DrawingMoveTapValue, spots[move.id], drawing.size) {
                    tone(DrawingSound.CLICK)
                    onMove(move.value.to.toInt())
                }
            }
        }
        drags.forEach { move ->
            key(move.id) {
                val stops = drawing.wayOf(move)
                DragTarget(
                    move = move as DrawingMove.DrawingMoveDragValue,
                    spot = spots[move.id],
                    size = drawing.size,
                    at = held?.takeIf { it.move.id == move.id }?.at ?: drawing.placeOf(move, show, spots),
                    onDrag = { from, by ->
                        val at = dragged(stops, from, by)
                        held = Held(move, at)
                        motion.show(drawing.between(move, at, dark))
                    },
                    onDrop = { settles ->
                        val at = held?.at
                        held = null
                        if (settles && at != null) {
                            val to =
                                move.value.stops[at.roundToInt()]
                                    .to
                                    .toInt()
                            if (to != show.place) onMove(to)
                        }
                    },
                    onStep = { at ->
                        val to =
                            move.value.stops[at.coerceIn(move.value.stops.indices)]
                                .to
                                .toInt()
                        if (to != show.place) onMove(to)
                    },
                )
            }
        }
    }
}

@Composable
internal fun isDark(): Boolean = MaterialTheme.colorScheme.background.luminance() < 0.5f

@Composable
private fun rememberDrawingTone(): (DrawingSound) -> Unit {
    val audio = LocalLessonSounds.current
    val silent = !audio.soundsOn()
    return remember(audio.sounds, silent) { { audio.sounds?.play(it, silent) } }
}

private fun Drawing.wayOf(move: DrawingMove): List<Offset> =
    move.stops.orEmpty().map { stop -> spots(places[stop.to.toInt()].picture.toInt())[move.id]?.area?.center ?: Offset.Zero }

private fun Drawing.placeOf(
    move: DrawingMove,
    show: DrawingShow,
    spots: Map<String, Spot>,
): Float {
    val at = move.stops.orEmpty().indexOfFirst { it.to.toInt() == show.place }
    return if (at >= 0) at.toFloat() else placeAlong(wayOf(move), spots[move.id]?.area?.center ?: Offset.Zero)
}

private fun Drawing.between(
    move: DrawingMove,
    at: Float,
    dark: Boolean,
): List<DrawnShape> {
    val stops = move.stops.orEmpty()
    val picture = { stop: Int -> picture(places[stops[stop.coerceAtMost(stops.lastIndex)].to.toInt()].picture.toInt(), dark) }
    val index = at.toInt()
    return PictureBlend(picture(index), picture(index + 1)).at(at - index)
}

/** After a try, what's touched is where the film left it, or where it was before when the drawing doesn't have it there anymore. */
private fun Drawing.touchSpots(show: DrawingShow): Map<String, Spot> {
    val place = places[show.place]
    val ended = spots(ending(show.place))
    val usesEnd = show.run == DrawingRun.Done && place.moves.all { it.id in ended }
    return if (usesEnd) ended else spots(place.picture.toInt())
}

/** All of the drawing but [look], for a screen about that part: lines on the drawing's edge spill a little past it. */
private fun fadedAround(
    look: Rect,
    drawing: Size,
) = Path().apply {
    fillType = PathFillType.EvenOdd
    addRect(Rect(Offset.Zero, drawing).inflate(SPILL))
    addRoundRect(RoundRect(look, CornerRadius(LOOK_ROUND)))
}

private fun DrawScope.drawHighlight(
    words: DrawnShape.Words,
    color: Color,
) = drawRoundRect(
    color,
    Offset(words.left - HIGHLIGHT_BESIDE, words.baseline - words.size * HIGHLIGHT_ABOVE),
    Size(words.width + HIGHLIGHT_BESIDE * 2, words.size * HIGHLIGHT_HEIGHT),
    CornerRadius(HIGHLIGHT_BESIDE),
    alpha = words.frame.opacity,
)

/** Milliseconds since what can be touched appeared, for its rings, arrows and nods; many things nod again while nobody touches them. */
@Composable
private fun rememberNudge(
    shown: Boolean,
    things: List<String>,
    repeats: Boolean,
): () -> Float {
    val millis = remember { mutableFloatStateOf(0f) }
    LaunchedEffect(shown, things, repeats) {
        millis.floatValue = 0f
        if (!shown) return@LaunchedEffect
        do {
            val began = withFrameNanos { it }
            while (millis.floatValue < NUDGE_ENDS) {
                millis.floatValue = withFrameNanos { it - began } / NANOS
            }
            if (repeats) {
                delay(NOD_AGAIN - NUDGE_ENDS.toLong())
                millis.floatValue = 0f
            }
        } while (repeats)
    }
    return { millis.floatValue }
}

/** From 0 to 1 and back, twice, each time in [length] milliseconds. */
internal fun pulseAt(
    millis: Float,
    length: Float,
): Float {
    val cycle = millis / length
    if (cycle <= 0f || cycle >= 2f) return 0f
    val share = cycle % 1f
    return smooth(if (share < 0.5f) share * 2 else (1 - share) * 2)
}

/** Up, a little past where it was, and back. */
private fun nodAt(millis: Float): Float {
    val at = millis - NOD_WAITS
    return when {
        at <= 0f || at >= NOD_RESTS -> 0f
        at < NOD_UP -> NOD_HEIGHT * smooth(at / NOD_UP)
        at < NOD_DOWN -> NOD_HEIGHT + (1 - NOD_HEIGHT) * smooth((at - NOD_UP) / (NOD_DOWN - NOD_UP))
        else -> 1 - smooth((at - NOD_DOWN) / (NOD_RESTS - NOD_DOWN))
    }
}

/** Over a thing that's touched, never smaller than a finger however small the drawing. */
private fun Modifier.overSpot(
    spot: Spot?,
    drawing: Size,
    beyond: Float = 0f,
) = layout { measurable, constraints ->
    val scale = constraints.maxWidth / drawing.width
    val area = spot?.area ?: Rect(Offset.Zero, FINGER_TIP)
    val least = FINGER.roundToPx()
    val width = ((area.width + beyond) * scale).roundToInt().coerceAtLeast(least)
    val height = ((area.height + beyond) * scale).roundToInt().coerceAtLeast(least)
    val placeable = measurable.measure(Constraints.fixed(width, height))
    layout(constraints.maxWidth, constraints.maxHeight) {
        placeable.place((area.center.x * scale - width / 2f).roundToInt(), (area.center.y * scale - height / 2f).roundToInt())
    }
}

@Composable
private fun TapTarget(
    move: DrawingMove.DrawingMoveTapValue,
    spot: Spot?,
    size: Size,
    onTap: () -> Unit,
) = Box(
    Modifier
        .overSpot(spot, size)
        .clip(RoundedCornerShape(ZoonkRadius.xl))
        .pointerHoverIcon(PointerIcon.Hand)
        .clickable(role = Role.Button, onClick = onTap)
        .semantics { contentDescription = move.value.label },
)

@Composable
private fun DragTarget(
    move: DrawingMove.DrawingMoveDragValue,
    spot: Spot?,
    size: Size,
    at: Float,
    onDrag: (from: Float, by: Offset) -> Unit,
    onDrop: (settles: Boolean) -> Unit,
    onStep: (Int) -> Unit,
) {
    val here by rememberUpdatedState(at)
    val dragging by rememberUpdatedState(onDrag)
    val dropping by rememberUpdatedState(onDrop)
    val stepping by rememberUpdatedState(onStep)
    val interaction = remember { MutableInteractionSource() }
    val stops = move.value.stops
    val nearest = at.roundToInt()
    var scale by remember { mutableFloatStateOf(1f) }

    Box(
        Modifier
            .layout { measurable, constraints ->
                scale = constraints.maxWidth / size.width
                val placeable = measurable.measure(constraints)
                layout(placeable.width, placeable.height) { placeable.place(0, 0) }
            }.overSpot(spot, size, BEYOND)
            .systemGestureExclusion()
            .pointerHoverIcon(PointerIcon.Hand)
            .semantics {
                contentDescription = move.value.label
                stateDescription = stops[nearest].label
                progressBarRangeInfo =
                    ProgressBarRangeInfo(nearest.toFloat(), 0f..stops.lastIndex.toFloat(), (stops.size - 2).coerceAtLeast(0))
                setProgress { target ->
                    stepping(target.roundToInt())
                    true
                }
            }.pointerInput(move.id) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    val from = here
                    dragging(from, Offset.Zero)
                    var settles = false
                    try {
                        settles =
                            drag(down.id) { change ->
                                change.consume()
                                dragging(from, (change.position - down.position) / scale)
                            }
                    } finally {
                        dropping(settles)
                    }
                }
            }.onKeyEvent { event ->
                val by =
                    when (event.key) {
                        Key.DirectionRight, Key.DirectionUp -> 1
                        Key.DirectionLeft, Key.DirectionDown -> -1
                        else -> 0
                    }
                if (by != 0 && event.type == KeyEventType.KeyDown) stepping(here.roundToInt() + by)
                by != 0
            }.clip(RoundedCornerShape(ZoonkRadius.xl))
            .focusable(interactionSource = interaction)
            .indication(interaction, ripple()),
    )
}

private val WIDEST = 360.dp
private val FINGER = 48.dp
private val FINGER_TIP = Size(44f, 44f)
private const val BEYOND = 16f
private const val HIGHLIGHT = 0.35f
private const val HIGHLIGHT_BESIDE = 4f
private const val HIGHLIGHT_ABOVE = 1.06f
private const val HIGHLIGHT_HEIGHT = 1.4f
private const val WORDS_CLEARANCE = 3f
private const val FADED = 0.8f
private const val SPILL = 8f
private const val LOOK_ROUND = 14f
private const val NANOS = 1_000_000f
private const val NUDGE_ENDS = 2_200f
private const val RING_WAITS = 350f
private const val RING_BREATH = 900f
private const val ARROW_WAITS = 400f
private const val ARROW_NOD = 700f
private const val ARROW_GOES = 5f
private const val NOD_WAITS = 500f
private const val NOD_UP = 280f
private const val NOD_DOWN = 560f
private const val NOD_RESTS = 980f
private const val NOD_HEIGHT = -4f
private const val NOD_AGAIN = 7_000L
