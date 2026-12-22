package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.music.MusicSoundButton
import com.zoonk.android.feature.activities.music.MusicSoundNote
import com.zoonk.android.feature.activities.music.rememberMusicAudio
import com.zoonk.android.feature.activities.play.drawing.InstrumentPosition
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.theme.ZoonkRadius

const val PLAY = "play"

/** The set a practice plays on the learner's instrument, null for any other step. */
val LessonStep.playSet: PlaySet?
    get() = (content as? StepContent.Activity)?.takeIf { it.frame.template == PLAY && it.frame.practice != null }?.score?.toPlaySet()

/** One segment per part, as the header counts them. */
fun partSegments(
    parts: Int,
    current: Int,
): List<TaskSegment> =
    List(parts) { index ->
        when {
            index < current -> TaskSegment.Done
            index == current -> TaskSegment.Current
            else -> TaskSegment.Ahead
        }
    }

/** An explanation's new note or chord, on the instrument. A set is played on a screen of its own ([PlaySetView]). */
val playRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { props ->
            val set = remember(props.score) { props.score?.toPlaySet() }
            if (set != null) NewThing(set)
        },
    )

/** The lesson's new note or chord, on the instrument, before the set asks for it. The app never listens here. */
@Composable
internal fun NewThing(set: PlaySet) {
    val steps =
        remember(set) {
            set.parts
                .flatMap { it.steps }
                .filterIsInstance<PlayStep.Sounded>()
                .fold(emptyList<PlayStep.Sounded>()) { all, step -> if (all.any { it.asksTheSameAs(step) }) all else all + step }
        }
    var picked by rememberSaveable(set) { mutableIntStateOf(0) }
    val step = steps.getOrNull(picked) ?: return
    val words = rememberPlayWords(set)
    val audio = rememberMusicAudio()
    val sound = remember(set, audio) { InstrumentSound(set, audio) }
    val device = rememberPlayDevice()

    fun hear(index: Int) {
        picked = index
        sound.stop()
        sound.play(listOf(PlayNote(inMs = 0.0, lastsMs = HEAR_MS, midis = steps[index].midis)))
    }

    ActivityCanvas(description = words.spoken(step)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(words.name(step), style = MaterialTheme.typography.displayLarge, maxLines = 1)
            MusicSoundButton(stringResource(R.string.activities_play_hear), onClick = { hear(picked) })
        }
        if (set.drawing != PlaySet.Drawing.Voice) {
            Box(Modifier.fillMaxWidth().heightIn(max = 320.dp), contentAlignment = Alignment.Center) {
                InstrumentPosition(
                    set.drawing,
                    step.position,
                    Modifier.widthIn(max = 512.dp),
                    positions = steps.map { it.position },
                    isFlipped = device.isLeftHanded,
                )
            }
        }
        if (steps.size > 1) Picks(steps, picked, words, ::hear)
        MusicSoundNote(audio)
    }
}

/** A singer's notes climb as the voice does. */
@Composable
private fun Picks(
    steps: List<PlayStep.Sounded>,
    picked: Int,
    words: PlayWords,
    onPick: (Int) -> Unit,
) {
    val heights = steps.map { (it.position as? Position.Height)?.semitones ?: 0 }
    val (width, height) = with(LocalDensity.current) { PICK_WIDTH.toDp() to PICK_HEIGHT.toDp() }

    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.Bottom,
    ) {
        steps.forEachIndexed { index, step ->
            val name = words.spokenName(step)
            StepChip(
                words.name(step),
                if (index == picked) StepState.Now else StepState.Ahead,
                Modifier
                    .padding(bottom = RISE * (heights[index] - heights.min()))
                    .width(width)
                    .height(height)
                    .clip(RoundedCornerShape(ZoonkRadius.xl))
                    .selectable(index == picked, role = Role.RadioButton) { onPick(index) }
                    .semantics { contentDescription = name },
                fill = MaterialTheme.colorScheme.surface,
            )
        }
    }
}

private const val HEAR_MS = 1600.0
private val PICK_WIDTH = 56.sp
private val PICK_HEIGHT = 48.sp
private val RISE = 12.dp
