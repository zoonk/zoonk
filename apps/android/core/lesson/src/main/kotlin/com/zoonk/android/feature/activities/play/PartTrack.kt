package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.feature.activities.music.AbcTune
import com.zoonk.android.feature.activities.music.DrawnNotation
import com.zoonk.android.feature.activities.music.NotationDrawing
import com.zoonk.android.feature.activities.music.NotationElementId
import com.zoonk.android.feature.activities.music.NotationTextStyles
import com.zoonk.android.ui.theme.withTabularFigures
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** The part as blocks, tab or a staff: what core says suits what the learner is learning to read. */
@Composable
internal fun PartTrack(
    part: PlayPart,
    set: PlaySet,
    snapshot: PlaySnapshot,
    words: PlayWords,
    isTight: Boolean,
    modifier: Modifier = Modifier,
) {
    val strings = set.strings
    val abc = part.abc

    when {
        part.view == PlayPart.View.Tab && strings != null -> {
            TabTrack(
                part,
                snapshot,
                strings.size,
                if (isTight) TIGHT_TAB_ROW else TAB_ROW,
                modifier,
            )
        }

        part.view == PlayPart.View.Staff && abc != null -> {
            StaffTrack(part, abc, snapshot, modifier)
        }

        else -> {
            BlockTrack(part, snapshot, words, modifier)
        }
    }
}

@Composable
private fun BlockTrack(
    part: PlayPart,
    snapshot: PlaySnapshot,
    words: PlayWords,
    modifier: Modifier,
) {
    val density = LocalDensity.current
    val states = remember(snapshot, part) { snapshot.stepStates(part) }
    // The shortest step still fits its name, and a short part fills the row.
    val layoutOf =
        remember(part, density) {
            { room: Float ->
                val shortest = part.steps.minOf { it.beats }.toFloat()
                val narrowest = with(density) { NARROWEST.toPx() } / shortest
                val widest = with(density) { WIDEST.toPx() } / shortest
                TrackLayout.even(part, max(narrowest, min(widest, room / part.beats.last().toFloat())))
            }
        }

    Track(snapshot, layoutOf, modifier.height(BLOCK_ROW)) {
        Chips(part, states, words) { Modifier.fillMaxHeight().padding(vertical = 12.dp) }
    }
}

/** The strip's chips in sight, each over the time it lasts. */
@Composable
internal fun TrackScope.Chips(
    part: PlayPart,
    states: List<StepState>,
    words: PlayWords,
    /** Help lights up the note to sing, which has no drawing of its own. */
    isHinted: Boolean = false,
    place: (index: Int) -> Modifier,
) {
    val density = LocalDensity.current

    for (index in visible) {
        val state = states[index]
        if (state == StepState.Hidden) continue

        key(index) {
            val width = with(density) { (layout.xs[index + 1] - layout.xs[index]).toDp() }
            StepChip(
                words.name(part.sequence[index]),
                state,
                Modifier
                    .offset { IntOffset((offset + layout.xs[index]).roundToInt(), 0) }
                    .width(width)
                    .then(place(index))
                    .padding(horizontal = GAP / 2),
                isHinted = isHinted && state == StepState.Now,
                nameAt = { inSight(index) },
            )
        }
    }
}

/** Where the middle of a long step's part in sight is, from its own middle, so its name never runs off the strip. */
private fun TrackScope.inSight(index: Int): Int {
    val start = offset + layout.xs[index]
    val end = offset + layout.xs[index + 1]
    if (end - start < room * LONG_SHARE) return 0
    return ((max(start, 0f) + min(end, room) - start - end) / 2).roundToInt()
}

/** One line per string, the thinnest on top, and on it the fret to press: how guitar music is written. */
@Composable
private fun TabTrack(
    part: PlayPart,
    snapshot: PlaySnapshot,
    strings: Int,
    rowHeight: TextUnit,
    modifier: Modifier,
) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val states = remember(snapshot, part) { snapshot.stepStates(part) }
    val ground = MaterialTheme.colorScheme.surface
    val ink = MaterialTheme.colorScheme.onSurface
    val line = ink.copy(alpha = 0.2f)
    val inks = StepState.entries.associateWith { stepInk(it).ink }
    val now = ink.takeIf { snapshot.timeline == null }
    val style =
        MaterialTheme.typography.titleLarge
            .copy(
                fontSize = rowHeight * FRET_SHARE,
                fontWeight = FontWeight.SemiBold,
            ).withTabularFigures()
    val row = with(density) { rowHeight.toPx() }
    val top = with(density) { (MARK_ROOM + 2.dp).toPx() } + row / 2
    val layoutOf =
        remember(part, density) {
            { _: Float ->
                TrackLayout.even(part, with(density) { SHORTEST_FRET.toPx() } / min(1.0, part.steps.minOf { it.beats }).toFloat())
            }
        }
    val frets =
        remember(part, style, density) {
            part.sequence
                .flatMap { (it as? PlayStep.Sounded)?.position.presses() }
                .mapNotNull { it?.fret }
                .distinct()
                .associateWith { measurer.measure("$it", style, softWrap = false, density = density) }
        }
    val lead = if (part.pickup > 0) part.beatsPerBar - part.pickup else 0.0

    Track(
        snapshot = snapshot,
        layoutOf = layoutOf,
        modifier = modifier.height(with(density) { (top + (strings - 1) * row + row / 2).toDp() }),
        ground = { repeat(strings) { drawLine(line, Offset(0f, top + it * row), Offset(size.width, top + it * row), 1.dp.toPx()) } },
    ) {
        val inset = with(density) { TAB_INSET.toPx() }

        Canvas(Modifier.fillMaxSize()) {
            for (index in visible) {
                val beat = layout.beats[index]
                if (beat > 0 && (beat + lead) % part.beatsPerBar == 0.0) {
                    val x = offset + layout.xs[index]
                    drawLine(line, Offset(x, top), Offset(x, top + (strings - 1) * row), 1.dp.toPx())
                }
            }

            for (index in visible) {
                val state = states[index]
                val x = offset + layout.xs[index] + inset
                mark(state, x, inks.getValue(state), now)
                if (state == StepState.Hidden) continue

                (part.sequence[index] as? PlayStep.Sounded)?.position.presses().forEachIndexed { string, press ->
                    if (press == null) return@forEachIndexed
                    val text = frets.getValue(press.fret)
                    val center = Offset(x, top + (strings - 1 - string) * row)
                    val isNow = state == StepState.Now
                    drawCircle(if (isNow) ink else ground, max(row, text.size.width.toFloat()) / 2, center)
                    drawText(
                        text,
                        if (isNow) ground else inks.getValue(state),
                        center - Offset(text.size.width / 2f, text.size.height / 2f),
                    )
                }
            }
        }
    }
}

private fun Position?.presses(): List<Position.Press?> = (this as? Position.Neck)?.strings.orEmpty()

@Composable
private fun StaffTrack(
    part: PlayPart,
    abc: String,
    snapshot: PlaySnapshot,
    modifier: Modifier,
) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val typography = MaterialTheme.typography
    val states = remember(snapshot, part) { snapshot.stepStates(part) }
    val ink = MaterialTheme.colorScheme.onSurface
    val inks = StepState.entries.associateWith { stepInk(it).ink }
    val now = ink.takeIf { snapshot.timeline == null }

    val staff =
        remember(abc, part.times, density, typography) {
            val drawing =
                NotationDrawing.of(
                    tune = AbcTune.parse(abc).repeated(part.times),
                    width = null,
                    space = with(density) { STAFF_SPACE.toDp().value },
                    tabSpace = null,
                    textHeight = 0f,
                )
            DrawnNotation.of(drawing, measurer, NotationTextStyles.of(typography), density)
        }
    val steps =
        remember(staff) {
            staff.drawing.centers.entries
                .sortedWith(compareBy({ it.key.bar }, { it.key.index }))
        }
    val layoutOf =
        remember(staff, steps, part) {
            { _: Float -> TrackLayout(part.beats, (steps.map { it.value } + staff.drawing.end).map { it * density.density }) }
        }
    val places = remember(steps) { steps.withIndex().associate { (index, step) -> step.key to index } }

    Track(
        snapshot = snapshot,
        layoutOf = layoutOf,
        modifier = modifier.height(staff.drawing.height.dp + MARK_ROOM + STAFF_PAD),
    ) {
        Canvas(Modifier.fillMaxSize()) {
            for (index in visible) mark(states[index], offset + layout.xs[index], inks.getValue(states[index]), now)

            translate(offset, MARK_ROOM.toPx()) {
                with(staff) {
                    draw { element ->
                        val state = element?.let { places[it] }?.let { states[it] }
                        when (state) {
                            StepState.Heard -> inks.getValue(state)
                            StepState.Along, StepState.Open -> inks.getValue(state).copy(alpha = PASSED_ALPHA)
                            else -> ink
                        }
                    }
                }
            }
        }
    }
}

/** The tune as many times as it's played, ending once. */
private fun AbcTune.repeated(times: Int): AbcTune {
    val between = bars.mapIndexed { index, bar -> if (index == bars.lastIndex) bar.copy(end = AbcTune.BarLine.Single) else bar }
    return copy(bars = List(times - 1) { between }.flatten() + bars)
}

/** Over written music: a check for each note heard, an open ring for each one that wasn't, a dot for the one it waits for. */
private fun DrawScope.mark(
    state: StepState,
    x: Float,
    color: Color,
    /** Null on the beat, where the line over the notes marks now. */
    now: Color?,
) {
    val center = Offset(x, MARK_CENTER.toPx())

    when (state) {
        StepState.Heard -> {
            val reach = 7.dp.toPx()
            val check =
                Path().apply {
                    moveTo(center.x - reach, center.y)
                    lineTo(center.x - reach * 0.25f, center.y + reach * 0.7f)
                    lineTo(center.x + reach, center.y - reach * 0.6f)
                }
            drawPath(check, color, style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        }

        StepState.Now -> {
            now?.let { drawCircle(it, 7.dp.toPx(), center) }
        }

        StepState.Open -> {
            val dash = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))
            drawCircle(color.copy(alpha = 0.6f), 7.dp.toPx(), center, style = Stroke(2.dp.toPx(), pathEffect = dash))
        }

        StepState.Ahead, StepState.Along, StepState.Hidden -> {}
    }
}

private const val LONG_SHARE = 0.4f
private const val PASSED_ALPHA = 0.6f
private val BLOCK_ROW = 80.dp
private val NARROWEST = 60.sp
private val WIDEST = 128.sp
private val GAP = 6.dp
private val MARK_ROOM = 24.dp
private val MARK_CENTER = 11.dp
private val SHORTEST_FRET = 44.sp
private val STAFF_PAD = 4.dp
private val STAFF_SPACE = 11.sp
private val TAB_INSET = 20.dp
private const val FRET_SHARE = 0.75f
private val TAB_ROW = 24.sp
private val TIGHT_TAB_ROW = 18.sp
