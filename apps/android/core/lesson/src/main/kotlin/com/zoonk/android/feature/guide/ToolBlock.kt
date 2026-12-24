package com.zoonk.android.feature.guide

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.LocalPracticeWork
import com.zoonk.android.feature.activities.PracticeWork
import com.zoonk.android.feature.activities.controlAnswer
import com.zoonk.android.feature.activities.controls
import com.zoonk.android.feature.activities.music.KeyboardFretboard
import com.zoonk.android.feature.activities.music.MusicInstrument
import com.zoonk.android.feature.activities.music.MusicSound
import com.zoonk.android.feature.activities.music.rememberMusicAudio
import com.zoonk.android.feature.activities.numericAnswer
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.activities.selectionIds
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.drawnFrom
import com.zoonk.android.feature.player.steps.ActivityPanelNote
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.api.models.GuideBlock
import com.zoonk.api.models.GuideTool
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** One of the tool's own controls, where the turn asks the learner to move it. */
@Immutable
internal class ToolControl(
    val name: String,
    /** Where the learner left it; null where the turn opens. */
    val position: Double?,
    val isLive: Boolean,
    val onMove: (Double) -> Unit,
)

private fun ToolControl.positionIn(answer: ActivityAnswer?): Double? = answer.numericValue ?: answer.controls?.get(name)

private fun ToolControl.on(answer: ActivityAnswer?): ActivityAnswer? =
    when {
        position == null -> answer
        answer.numericValue != null -> numericAnswer(position)
        else -> controlAnswer(answer.controls.orEmpty() + (name to position))
    }

private fun savedParts(value: String?): List<String> {
    val saved = value?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() } as? JsonArray ?: return emptyList()
    return saved.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
}

private fun changedPart(
    before: List<String>,
    after: List<String>,
): String? = after.find { it !in before } ?: before.find { it !in after }

/**
 * The template's own canvas, drawn as this turn has it. It holds still unless the turn is about pressing a part of it, moving
 * one control or using all of it ([free], the learner's work with it).
 */
@Composable
internal fun ToolBlock(
    block: GuideTool,
    step: LessonStep,
    control: ToolControl?,
    taps: BlockTaps,
    free: PracticeWork?,
    navigator: AppNavigator?,
) {
    val content = step.content as? StepContent.Activity ?: return
    val drawn = remember(block, content) { block.drawnFrom(content.content) } ?: return
    val renderer = drawn.frame.renderer ?: return
    val isTapped = taps.names.isNotEmpty()
    // Listening to a melody again answers nothing, so its player is always live.
    val isStill = free == null && control?.isLive != true && !taps.isLive && content.frame.template != NOTATION_PLAYER

    // A canvas reads its place when it's first drawn, so each new one is a new canvas.
    key(block, taps.presses, free != null) {
        var freeAnswer by remember { mutableStateOf(block.answer) }
        val answer =
            when {
                free != null -> freeAnswer
                taps.found.isNotEmpty() -> selectionAnswer(taps.found)
                control != null -> control.on(block.answer)
                else -> block.answer
            }

        fun tap(part: String?) {
            if (taps.isLive && part != null) taps.onTap(part)
        }

        val work =
            free ?: PracticeWork(block.work) { name, value ->
                if (taps.isLive) tap(changedPart(savedParts(block.work[name]), savedParts(value)))
            }

        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.fillMaxWidth().focusProperties { canFocus = !isStill }) {
                ActivityPanelNote(drawn.frame) {
                    CompositionLocalProvider(
                        LocalPracticeWork provides work,
                        LocalToolTaps provides if (isTapped) ToolTaps(taps.names, taps.wrong) else null,
                    ) {
                        renderer.canvas(
                            ActivityProps(
                                drawn.content,
                                answer = answer,
                                expected = null,
                                isCorrect = null,
                                phase = if (block.explores) ActivityPhase.Explore else ActivityPhase.Answering,
                                isLocked = isStill,
                                onAnswerChange = { next ->
                                    if (free != null) freeAnswer = next
                                    if (control?.isLive == true) control.positionIn(next)?.let(control.onMove)
                                    next.selectionIds?.let { tap(changedPart(taps.found, it)) }
                                },
                                baseMap = content.baseMap,
                                // As the web has it: a tool that asks nothing rounds nothing for an answer.
                                roundedAnswer = content.roundedAnswer.takeUnless { block.explores },
                                preview = free == null && control?.isLive != true,
                                stepId = step.id,
                                step = step,
                                navigator = navigator,
                                codeLanguage = content.codeLanguage,
                                score = content.score,
                            ),
                        )
                    }
                }
                if (isStill) {
                    Box(Modifier.matchParentSize().pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } })
                }
            }
            // The lesson's own screen moves a run on from its bar, where a guide keeps Continue.
            val turn = if (free == null) null else renderer.practice.read(content, freeAnswer)?.turn
            turn?.let {
                OutlinedButton(onClick = { freeAnswer = it.answer }, Modifier.fillMaxWidth()) { Text(stringResource(it.label)) }
            }
        }
    }
}

private const val NOTATION_PLAYER = "notationPlayer"
private const val KEYBOARD = "keyboardFretboard"

/** Each press on a keyboard's turn sounds the keys that are down now, the same way Listen does. */
@Composable
internal fun KeyboardSound(
    step: LessonStep,
    shown: GuidedTurn,
) {
    if ((step.content as? StepContent.Activity)?.frame?.template != KEYBOARD) return
    val audio = rememberMusicAudio()
    val place = shown.turn.id to shown.done.presses.size
    val heard = remember { arrayOf(place) }

    LaunchedEffect(place) {
        val (turn, presses) = heard[0]
        heard[0] = place
        if (turn != place.first || place.second <= presses) return@LaunchedEffect
        val keyboard =
            shown.progress.scene
                .filterIsInstance<GuideBlock.GuideToolValue>()
                .firstOrNull()
                ?.value
        val keys = savedParts(keyboard?.work?.get("pressed")).mapNotNull(String::toIntOrNull)
        audio.stop()
        if (keys.isNotEmpty()) {
            audio.play(
                MusicSound.together(keys.map { KeyboardFretboard.KEYBOARD_FROM + it }, gap = KeyboardFretboard.CHORD_GAP),
                MusicInstrument.Piano,
            )
        }
    }
}
