package com.zoonk.android.feature.player.steps

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.audio.LocalLessonSounds
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.player.drawing.BoardProgress
import com.zoonk.android.feature.player.drawing.Drawing
import com.zoonk.android.feature.player.drawing.DrawingPart
import com.zoonk.android.feature.player.drawing.DrawnEndings
import com.zoonk.android.feature.player.drawing.EndingsPlay
import com.zoonk.android.feature.player.drawing.NamedIcon
import com.zoonk.android.feature.player.engine.firstTaps
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.missDip
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.richtext.FeedbackLine
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.plainText
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.api.models.DrawnBoardEndingsInner
import kotlinx.serialization.json.Json
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/**
 * A drawn lesson's last question: one new situation at a time over the lesson's own endings, drawn small. They tap the one it goes
 * with and it lands there; a miss says why where they tapped and they tap again, so at the end the whole lesson is on one screen. The
 * answer is each situation's first tap, sent by itself once the last one lands.
 */
@Composable
internal fun EndingsView(
    step: LessonStep,
    content: StepContent.Activity,
    endings: DrawnEndings,
    /** What the lesson keeps of the board, so leaving halfway neither clears a miss nor starts it over. */
    kept: String?,
    isAnswered: Boolean,
    isChecked: Boolean,
    isLocked: Boolean,
    actions: StepActions,
    part: StepPart,
    marking: LessonMarking?,
) {
    val fields = (content.content as CategorizeContent).value.fields
    val things =
        remember(endings) {
            endings.content.asks.map { ask ->
                val item = fields.items.first { it.id == ask.itemId }
                AskedThing(item.id, item.groupId, item.why, ask.ask, NamedIcon(endings.drawing.icons[ask.icon], item.text))
            }
        }
    val homes = remember(things) { things.map { it.id to it.home } }
    val made =
        remember(kept, isAnswered) {
            val saved = kept?.let { runCatching { Json.decodeFromString<BoardProgress>(it) }.getOrNull() } ?: BoardProgress.NothingTapped
            if (isAnswered) saved else saved.reopened(homes.size)
        }
    val play = if (isChecked) EndingsPlay.done(homes) else EndingsPlay(homes, made)
    // What was in its place already is there when the screen opens, without landing again.
    val opened = remember(step.id) { play.landed }
    val landsNow = play.landed > opened && play.missed.isEmpty()
    val room = DrawnRoom.current()
    val asked = things.getOrNull(play.landed)
    val audio = LocalLessonSounds.current
    val view = LocalView.current
    val silent = !audio.soundsOn()

    val afterTap = { group: String -> if (isLocked) null else play.tap(group) }
    val tap = { next: EndingsPlay ->
        if (next.isDone) actions.select(LessonAnswer.Activity(assignmentAnswer(next.made.firstTaps)))
        actions.editPractice(step.id, BoardProgress.KEY, Json.encodeToString(next.made))
        audio.sounds?.play(if (next.landed > play.landed) SoundCue.Right else SoundCue.Select, view, silent)
        if (next.isDone) actions.runPrimary()
    }
    val groups = endings.content.endings
    val pressed by rememberUpdatedState { index: Int ->
        val next = groups.getOrNull(index)?.let { afterTap(it.groupId) }
        next?.let(tap)
        next != null
    }
    LaunchedEffect(audio.sounds) { audio.sounds?.preload(listOf(SoundCue.Right, SoundCue.Select)) }
    DisposableEffect(actions) {
        actions.takeNumberKeys { pressed(it) }
        onDispose { actions.takeNumberKeys(null) }
    }

    QuestionScene(if (room == DrawnRoom.Tight) 12.dp else 20.dp) {
        if (part.showsScreen) {
            IdeaStrip(marking, step.marks)
            DrawnTask((asked ?: things.last()).ask, content.frame.prompt.takeUnless { prompt -> things.any { it.ask == prompt } }, room)
        }
        if (part.showsTurn) {
            DrawnPanel(room) {
                Column(
                    Modifier.widthIn(max = WIDEST).fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(if (room == DrawnRoom.Tight) 6.dp else 12.dp),
                ) {
                    AskedCard(things, play.landed, arrives = landsNow, room)
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        groups.forEach { ending ->
                            key(ending.groupId) {
                                EndingRow(
                                    ending = ending,
                                    drawing = endings.drawing,
                                    box = drawingRoom(if (groups.all { it.part != null }) groups.size else Int.MAX_VALUE, room),
                                    label = fields.groups.first { it.id == ending.groupId }.label,
                                    landed = play.landedOn(ending.groupId).map { things[it].shown },
                                    landsNow = landsNow && !isChecked && homes[play.landed - 1].second == ending.groupId,
                                    isMissed = ending.groupId in play.missed,
                                    why = asked?.why?.takeIf { play.missed.lastOrNull() == ending.groupId },
                                    isDone = play.isDone,
                                    landingSize = if (room == DrawnRoom.Tight) 28.dp else 36.dp,
                                    onTap = { afterTap(ending.groupId)?.let(tap) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private class AskedThing(
    val id: String,
    val home: String,
    val why: String,
    val ask: String,
    val shown: NamedIcon,
)

@Composable
private fun AskedCard(
    things: List<AskedThing>,
    index: Int,
    arrives: Boolean,
    room: DrawnRoom,
) {
    Box(
        Modifier.fillMaxWidth().heightIn(min = if (room == DrawnRoom.Tight) 48.dp else 56.dp),
        contentAlignment = Alignment.Center,
    ) {
        // The room of the tallest, so the drawings under it never move as one situation follows another.
        things.forEach { SituationCard(it, room, Modifier.reservesRoom()) }
        // The last one stays with its question once everything is in place.
        val at = index.coerceAtMost(things.lastIndex)
        val asked = things.getOrNull(at) ?: return@Box
        val said = joinSentences(plainText(asked.ask), plainText(asked.shown.name))
        // One place that changes, so each new situation is said with its question.
        Box(
            Modifier.semantics(mergeDescendants = true) {
                liveRegion = LiveRegionMode.Polite
                contentDescription = said
            },
        ) {
            key(at) {
                val shown = rememberArrival(arrives, NEXT_WAITS)
                SituationCard(
                    asked,
                    room,
                    Modifier.graphicsLayer {
                        alpha = shown().coerceIn(0f, 1f)
                        translationY = -NEXT_RISE.toPx() * (1 - shown())
                    },
                )
            }
        }
    }
}

@Composable
private fun SituationCard(
    asked: AskedThing,
    room: DrawnRoom,
    modifier: Modifier,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val vertical = if (room == DrawnRoom.Tight) 4.dp else 8.dp
    Row(
        modifier
            .background(MaterialTheme.colorScheme.surface, shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .padding(start = 8.dp, end = 14.dp, top = vertical, bottom = vertical),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        DrawnIcon(asked.shown, ASKED_ICON)
        RichInlineText(asked.shown.name, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
    }
}

/** The room a row's drawing gets: the more endings, the lower each row, so the question and all of them fit on a phone. */
private fun drawingRoom(
    endings: Int,
    room: DrawnRoom,
): DpSize {
    val tight = room == DrawnRoom.Tight
    return when {
        endings < THREE -> DpSize(188.dp, if (tight) 88.dp else 124.dp)
        endings == THREE -> DpSize(172.dp, if (tight) 68.dp else 96.dp)
        else -> DpSize(148.dp, if (tight) 52.dp else 74.dp)
    }
}

/** One ending as wide as the board: its drawing, its name, and under it what landed there, or why the tap just made was wrong. */
@Composable
private fun EndingRow(
    ending: DrawnBoardEndingsInner,
    drawing: Drawing,
    box: DpSize,
    label: String,
    landed: List<NamedIcon>,
    landsNow: Boolean,
    isMissed: Boolean,
    why: String?,
    isDone: Boolean,
    landingSize: Dp,
    onTap: () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val result =
        when {
            isMissed -> AnswerResult.Wrong
            landed.isNotEmpty() -> AnswerResult.Right
            else -> null
        }
    val tone = answerTone(picked = false, result)
    val wrong = stringResource(R.string.player_verdict_incorrect)
    val dip = missDip(isMissed)

    Box(
        Modifier
            .fillMaxWidth()
            .graphicsLayer {
                scaleX = dip()
                scaleY = dip()
            }.clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .background(tone.container)
            .border(tone.border, shape)
            .clickable(enabled = !isDone && !isMissed, role = Role.Button, onClick = onTap)
            .semantics(mergeDescendants = true) {
                if (isMissed) stateDescription = wrong
                if (why != null) liveRegion = LiveRegionMode.Polite
            }.padding(horizontal = if (ending.part == null) 16.dp else 8.dp, vertical = 8.dp)
            // Without a picture, the room why a tap was wrong takes is there from the start.
            .heightIn(min = box.height),
        contentAlignment = Alignment.CenterStart,
    ) {
        val pictured = @Composable { modifier: Modifier ->
            FlowRow(
                modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                ending.part?.let {
                    DrawingPart(drawing, ending.place.toInt(), it, box, Modifier.height(box.height).alpha(if (isMissed) FADED else 1f))
                }
                // Large text goes under the drawing where a word wouldn't fit beside it.
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    EndingName(label)
                    if (landed.isNotEmpty()) Landings(landed, landsNow, landingSize)
                }
            }
        }
        if (why == null) {
            pictured(Modifier)
        } else {
            // So the row stays as tall as it was.
            pictured(Modifier.reservesRoom())
            Column(Modifier.revealWhenShown(why), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                EndingName(label, Modifier.padding(end = 24.dp * LocalDensity.current.fontScale))
                NotQuite(why)
            }
        }
        // In the corner, so it moves nothing when it comes.
        if (isMissed) {
            Box(Modifier.align(Alignment.TopEnd)) {
                LineMarker(nameStyle()) {
                    Icon(painterResource(R.drawable.ic_close), null, Modifier.size(16.dp), MaterialTheme.colorScheme.error)
                }
            }
        }
    }
}

@Composable
private fun EndingName(
    label: String,
    modifier: Modifier = Modifier,
) = RichInlineText(label, modifier, style = nameStyle())

@Composable
private fun nameStyle() = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold, lineBreak = LineBreak.Heading)

/** What landed on an ending, each over the last one's edge. */
@Composable
private fun Landings(
    landed: List<NamedIcon>,
    landsNow: Boolean,
    size: Dp,
) = Row(horizontalArrangement = Arrangement.spacedBy(-LANDED_OVER)) {
    landed.forEachIndexed { index, thing ->
        key(thing.name) {
            val arrival = rememberArrival(landsNow && index == landed.lastIndex)
            Box(
                Modifier
                    .graphicsLayer {
                        val left = 1 - arrival()
                        translationY = -LAND_FALL.toPx() * left
                        scaleX = 1 + LAND_GROWS * left
                        scaleY = 1 + LAND_GROWS * left
                    }.size(size)
                    .background(MaterialTheme.colorScheme.surface, CircleShape)
                    .border(answerTone(picked = false, AnswerResult.Right).border, CircleShape)
                    .semantics { contentDescription = thing.name },
                contentAlignment = Alignment.Center,
            ) { DrawnIcon(thing, size * LANDED_ICON) }
        }
    }
}

/** From 0 to 1 once as it comes in, or 1 at once for what was already there. */
@Composable
private fun rememberArrival(
    arrives: Boolean,
    waits: Int = 0,
): () -> Float {
    val still = animationsOff()
    val shown = remember { Animatable(if (arrives && !still) 0f else 1f) }
    LaunchedEffect(Unit) { shown.animateTo(1f, tween(ARRIVE_MILLIS, waits, ZoonkMotion.EaseSpring)) }
    return { shown.value }
}

private val WIDEST: Dp = 360.dp
private const val THREE = 3
private val ASKED_ICON = 40.dp
private val NEXT_RISE = 14.dp
private const val NEXT_WAITS = 250
private val LAND_FALL = 46.dp
private const val LAND_GROWS = 0.2f
private val LANDED_OVER = 12.dp
private const val LANDED_ICON = 0.67f
private const val FADED = 0.4f
private const val ARRIVE_MILLIS = 400

@Composable
private fun NotQuite(reason: String) =
    FeedbackLine(
        R.string.activities_solver_not_quite,
        itemLine(reason),
        label = SpanStyle(color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold),
        style = MaterialTheme.typography.bodyMedium,
    )
