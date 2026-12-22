package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.feature.activities.music.MusicNotes.OCTAVE
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** The notes to sing as steps up and down, and the learner's own voice as a dot that meets them. */
@Composable
internal fun SungTrack(
    part: PlayPart,
    snapshot: PlaySnapshot,
    words: PlayWords,
    pitch: () -> Double?,
    modifier: Modifier = Modifier,
) {
    val density = LocalDensity.current
    val states = remember(snapshot, part) { snapshot.stepStates(part) }
    val ink = MaterialTheme.colorScheme.onSurface
    val ground = MaterialTheme.colorScheme.surface
    val staff = remember(part) { SungStaff(part) }
    val shortest = with(density) { SHORTEST.toPx() }
    val layoutOf =
        remember(part, shortest) { { _: Float -> TrackLayout.even(part, shortest / min(1.0, part.steps.minOf { it.beats }).toFloat()) } }

    Track(snapshot, layoutOf, modifier) {
        val chip = with(density) { CHIP.toDp() }

        Chips(part, states, words) { index ->
            val share = staff.shareOf((part.sequence[index] as PlayStep.Note).midi.toDouble())
            Modifier.centeredAt(share).height(chip)
        }

        val asked = part.sequence.soundedFrom(snapshot.step) ?: return@Track
        val target = (part.sequence[asked] as PlayStep.Note).midi
        val isListening = snapshot.stage == PlayStage.Playing && !snapshot.work.isAlong && !snapshot.isSounding

        if (isListening) {
            Canvas(Modifier.fillMaxSize()) {
                val sung = pitch() ?: return@Canvas
                val x = if (snapshot.timeline == null) offset + layout.xs[asked] + shortest / 2 else lineAt(size.width)
                val own = nearestOctave(sung - (snapshot.work.transpose ?: 0), target)
                val edge = DOT.toPx() / 2 + 4.dp.toPx()
                val center = Offset(x, (staff.shareOf(own) * size.height).coerceIn(edge, size.height - edge))
                drawCircle(ground, edge, center)
                drawCircle(ink, DOT.toPx() / 2, center)
            }
        }
    }
}

/** Height is pitch, with room above the highest note and under the lowest to see how far off a voice is. */
private class SungStaff(
    part: PlayPart,
) {
    private val midis = part.steps.filterIsInstance<PlayStep.Note>().map { it.midi }
    private val lowest = midis.min() - ROOM_SEMITONES
    private val span = max(FEWEST_SEMITONES, midis.max() + ROOM_SEMITONES - lowest)

    fun shareOf(midi: Double): Float = ((lowest + span - midi) / span).toFloat().coerceIn(0f, 1f)

    private companion object {
        const val ROOM_SEMITONES = 3
        const val FEWEST_SEMITONES = 12
    }
}

/** Centered at [share] of the way down whatever holds it. */
private fun Modifier.centeredAt(share: Float): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints.copy(minHeight = 0))
        layout(placeable.width, constraints.maxHeight) {
            placeable.place(0, (share * constraints.maxHeight - placeable.height / 2f).roundToInt())
        }
    }

/** Any octave counts, so a low voice meets the same line as a high one. */
private fun nearestOctave(
    midi: Double,
    target: Int,
): Double = midi - OCTAVE * ((midi - target) / OCTAVE).roundToInt()

private val SHORTEST = 96.sp
private val CHIP = 40.sp
private val DOT = 22.dp
