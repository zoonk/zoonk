package com.zoonk.android.feature.activities.music

import android.content.res.Configuration
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.changedToDown
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarAction
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LessonStepAnswerActivityAnswerRhythm
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerRhythmValue as RhythmAnswerValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentRhythmTapperValue as RhythmTapperContent

val rhythmTapperRenderer =
    ActivityRenderer(
        practice =
            PracticeTool(
                saysMiss = true,
                isRight = { content, answer -> Rhythm.isRight(rhythmFields(content), answer.rhythm) },
            ),
        canvas = { if (it.preview) ShownRhythm(it) else TappedRhythm(it) },
    )

fun rhythmAnswer(tapTimesMs: List<Double>): ActivityAnswer =
    RhythmAnswerValue(LessonStepAnswerActivityAnswerRhythm(LessonStepAnswerActivityAnswerRhythm.Kind.RHYTHM, tapTimesMs))

private fun rhythmFields(content: ActivityStepContent): RhythmFields {
    val fields = (content as RhythmTapperContent).value.fields
    return RhythmFields(
        fields.pattern,
        fields.rounds.toInt(),
        fields.stepsPerBeat.toInt(),
        fields.tempo.toInt(),
        fields.toleranceMs.toInt(),
    )
}

internal val ActivityAnswer?.rhythm: LessonStepAnswerActivityAnswerRhythm? get() = (this as? RhythmAnswerValue)?.value

/** The rhythm to hear, each of its hits lighting as it sounds. */
@Composable
private fun ShownRhythm(props: ActivityProps) {
    val fields = remember(props.content) { rhythmFields(props.content) }
    val audio = rememberMusicAudio()
    val run = rememberRhythmRun(audio, fields) {}
    var hasHeard by rememberSaveable { mutableStateOf(false) }
    val isListening = run.phase == RhythmRun.Phase.Listening
    val listen = {
        hasHeard = true
        run.start(RhythmKind.Listen)
    }
    StopWhenInterrupted(audio, run)

    ActivityCanvas(description = rhythmDescription(fields)) {
        RhythmGrid(fields, rounds = 1, run.position, hits = null)
        MusicSoundNote(audio)
    }
    if (hasHeard && !isListening) {
        val taps = fields.hitSteps.size
        BarResult(
            ToolResult(pluralStringResource(R.plurals.activities_music_taps, taps, taps), tone = FeedbackTone.Neutral, replay = listen),
        )
    } else {
        ListenAction(busy = isListening, onPress = listen)
    }
}

/**
 * Main's rhythm tapper: a rhythm to tap over a click. A round starts from the bar, and when it ends each tap lands on the grid where
 * it was heard, so the learner sees which came early or late.
 */
@Composable
private fun TappedRhythm(props: ActivityProps) {
    val fields = remember(props.content) { rhythmFields(props.content) }
    val audio = rememberMusicAudio()
    val run = rememberRhythmRun(audio, fields) { taps -> if (taps.isNotEmpty()) props.onComplete(rhythmAnswer(taps)) }
    val pad = remember { FocusRequester() }
    val isBusy = run.isRunning || run.phase == RhythmRun.Phase.Listening
    val answer = props.answer.rhythm
    val hits =
        answer?.takeUnless { isBusy }?.let {
            Rhythm.results(fields.beatMs, it.deviceDelayMs, fields.tapTimes, it.tapTimesMs, fields.toleranceMs)
        }
    StopWhenInterrupted(audio, run)

    ActivityCanvas(description = rhythmDescription(fields), gap = 16.dp) {
        RhythmGrid(fields, fields.rounds, run.position, hits)
        RhythmTapPad(
            isActive = run.isRunning && !props.isLocked,
            isCountingIn = run.phase == RhythmRun.Phase.CountIn,
            focus = pad,
            onTap = { run.tap(it) },
        )
        MusicSoundNote(audio)
    }

    if (props.phase == ActivityPhase.Answering || props.isExploring) {
        if (!isBusy) ListenAgain { run.start(RhythmKind.Listen) }
        BarAction(
            stringResource(R.string.activities_music_start_tapping),
            onPress = {
                props.onAnswerChange(null)
                run.start(RhythmKind.Tap)
                pad.requestFocus()
            },
            plays = true,
            enabled = !isBusy && !props.isLocked,
        )
    }
    if (props.missed && hits != null) BarResult(tryResult(hits, answer.tapTimesMs.size))
}

@Composable
private fun StopWhenInterrupted(
    audio: MusicAudio,
    run: RhythmRun,
) {
    DisposableEffect(audio, run) {
        audio.onInterruption = { run.stop() }
        onDispose { audio.onInterruption = null }
    }
}

/** What the taps did, in words: how many were on the beat, and the one furthest from it. */
@Composable
private fun tryResult(
    hits: List<HitResult>,
    taps: Int,
): ToolResult {
    val extra = taps - hits.count { it.status != TapStatus.Missed }
    val onTime = hits.count { it.status == TapStatus.OnTime }
    val worst = Rhythm.worstHit(hits)
    val tap = formatNumber((worst?.index ?: 0) + 1.0, currentLocale())
    val line =
        when (worst?.value?.status) {
            TapStatus.Early -> stringResource(R.string.activities_music_tap_too_early, tap)

            TapStatus.Late -> stringResource(R.string.activities_music_tap_too_late, tap)

            TapStatus.Missed -> stringResource(R.string.activities_music_tap_missed, tap)

            // Every hit was on the beat, so what's wrong is a tap where there was none.
            TapStatus.OnTime, null -> pluralStringResource(R.plurals.activities_music_extra_taps, extra, extra)
        }
    return ToolResult(
        pluralStringResource(R.plurals.activities_music_taps_on_time, hits.size, onTime, hits.size),
        AnnotatedString(line),
    )
}

@Composable
private fun rhythmDescription(fields: RhythmFields): String =
    pluralStringResource(
        R.plurals.activities_music_rhythm_description,
        fields.pattern.length,
        fields.pattern.length,
        fields.stepsPerBeat,
        fields.hitSteps.joinToString(", ") { "${it + 1}" },
    )

/** Main's `RhythmGrid`: each round's steps left to right, hits filled, the step sounding now ringed, and each tap over its hit. */
@Composable
private fun RhythmGrid(
    fields: RhythmFields,
    rounds: Int,
    position: RhythmPosition?,
    hits: List<HitResult>?,
) {
    val hitsPerRound = fields.hitSteps.size

    ProvideLayoutDirection(LayoutDirection.Ltr) {
        Column(Modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(rounds) { round ->
                Row(verticalAlignment = Alignment.Bottom) {
                    fields.pattern.forEachIndexed { step, symbol ->
                        val isHit = symbol == 'x'
                        val hit = if (isHit) hits?.getOrNull(round * hitsPerRound + fields.hitSteps.indexOf(step)) else null
                        if (step > 0 && step % fields.stepsPerBeat == 0) Spacer(Modifier.width(BEAT_GAP))
                        StepCell(isHit = isHit, isPlaying = position?.round == round && position.step == step, result = hit?.status)
                    }
                }
            }
            Row {
                repeat(fields.beats) { beat ->
                    if (beat > 0) Spacer(Modifier.width(BEAT_GAP))
                    Row(Modifier.weight(fields.stepsPerBeat.toFloat())) {
                        Text(
                            "${beat + 1}",
                            Modifier.weight(1f).padding(start = STEP_GAP),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Visible,
                            softWrap = false,
                            style = MaterialTheme.typography.labelSmall.withTabularFigures(),
                            textAlign = TextAlign.Center,
                        )
                        if (fields.stepsPerBeat > 1) Spacer(Modifier.weight(fields.stepsPerBeat - 1f))
                    }
                }
            }
        }
    }
}

@Composable
private fun RowScope.StepCell(
    isHit: Boolean,
    isPlaying: Boolean,
    result: TapStatus?,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(STEP_CORNER)

    Column(
        Modifier.weight(1f).padding(start = STEP_GAP),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Box(Modifier.height(TAP_DOT), contentAlignment = Alignment.Center) { result?.let { TapMark(it) } }
        Box(
            Modifier
                .fillMaxWidth()
                .heightIn(max = STEP_HEIGHT)
                .aspectRatio(1f, matchHeightConstraintsFirst = false)
                .scale(if (isPlaying) PLAYING_SCALE else 1f)
                .clip(shape)
                .background(if (isHit) MaterialTheme.zoonk.vizAccent else colors.onSurface.copy(alpha = REST_ALPHA))
                .then(if (isPlaying) Modifier.border(2.dp, colors.onSurface, shape) else Modifier),
        )
    }
}

/** An early tap sits before its square and a late one after it. */
@Composable
private fun TapMark(status: TapStatus) {
    val colors = MaterialTheme.colorScheme
    val dot = Modifier.requiredSize(TAP_DOT)
    when (status) {
        TapStatus.OnTime -> Box(dot.background(colors.tertiary, CircleShape))
        TapStatus.Early -> Box(dot.offset(x = -TAP_SHIFT).background(MaterialTheme.zoonk.warning, CircleShape))
        TapStatus.Late -> Box(dot.offset(x = TAP_SHIFT).background(MaterialTheme.zoonk.warning, CircleShape))
        TapStatus.Missed -> Box(dot.border(2.dp, colors.error, CircleShape))
    }
}

/**
 * Main's `RhythmTapPad`: a tap counts when a finger lands, at the time the touch screen sensed it, however many are still
 * down, and Space taps from a keyboard. TalkBack's double tap taps too, though only as closely as its gesture allows.
 */
@Composable
internal fun RhythmTapPad(
    isActive: Boolean,
    isCountingIn: Boolean,
    focus: FocusRequester,
    onTap: (Double) -> Unit,
) {
    val active by rememberUpdatedState(isActive)
    val tap by rememberUpdatedState(onTap)
    val source = remember { MutableInteractionSource() }
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val border =
        if (isActive) BorderStroke(2.dp, MaterialTheme.zoonk.vizAccent) else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    val label = stringResource(if (isCountingIn) R.string.activities_music_get_ready else R.string.activities_music_tap_here)
    val configuration = LocalConfiguration.current
    val hasKeyboard =
        configuration.keyboard == Configuration.KEYBOARD_QWERTY && configuration.hardKeyboardHidden == Configuration.HARDKEYBOARDHIDDEN_NO

    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 128.dp)
            .clip(shape)
            .background(if (isActive) MaterialTheme.colorScheme.surface else Color.Transparent)
            .border(border, shape)
            .indication(source, ripple())
            .focusRequester(focus)
            .focusable()
            .onPreviewKeyEvent { event ->
                if (event.key != Key.Spacebar) return@onPreviewKeyEvent false
                if (active && event.type == KeyEventType.KeyDown && event.nativeKeyEvent.repeatCount == 0) {
                    tap(MusicClock.ofUptimeMillis(event.nativeKeyEvent.eventTime))
                }
                true
            }.pointerInput(Unit) {
                awaitPointerEventScope {
                    val presses = mutableMapOf<PointerId, PressInteraction.Press>()
                    while (true) {
                        awaitPointerEvent().changes.forEach { finger ->
                            if (finger.changedToDown() && active) {
                                tap(MusicClock.ofUptimeMillis(finger.uptimeMillis))
                                val press = PressInteraction.Press(finger.position)
                                presses[finger.id] = press
                                source.tryEmit(press)
                            } else if (!finger.pressed) {
                                presses.remove(finger.id)?.let { source.tryEmit(PressInteraction.Release(it)) }
                            }
                        }
                    }
                }
            }.semantics(mergeDescendants = true) {
                role = Role.Button
                if (!isActive) disabled()
                onClick {
                    tap(MusicClock.now())
                    true
                }
            }.alpha(if (isActive) 1f else INACTIVE_ALPHA)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(painterResource(R.drawable.ic_back_hand), contentDescription = null, modifier = Modifier.size(28.dp))
        Text(label, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
        if (hasKeyboard) {
            Text(
                stringResource(R.string.activities_music_or_space),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

private const val INACTIVE_ALPHA = 0.6f
private val STEP_GAP = 2.dp
private val BEAT_GAP = 6.dp
private val STEP_HEIGHT = 32.dp
private val STEP_CORNER = 3.dp
private val TAP_DOT = 10.dp
private val TAP_SHIFT = 9.dp
private const val REST_ALPHA = 0.1f
private const val PLAYING_SCALE = 1.15f
