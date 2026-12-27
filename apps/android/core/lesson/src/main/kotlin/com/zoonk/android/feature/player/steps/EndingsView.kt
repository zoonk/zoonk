package com.zoonk.android.feature.player.steps

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.player.drawing.DrawingPart
import com.zoonk.android.feature.player.drawing.DrawnEndings
import com.zoonk.android.feature.player.drawing.EndingsPlay
import com.zoonk.android.feature.player.drawing.NamedIcon
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.DrawnBoardEndingsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/**
 * A drawn lesson's last question: one new situation at a time over the lesson's own endings, drawn small. They tap the one it goes
 * with and it lands there; a miss says why and they tap again, so at the end the whole lesson is on one screen. The answer is each
 * situation's first tap, sent by itself once the last one lands.
 */
@Composable
internal fun EndingsView(
    step: LessonStep,
    content: StepContent.Activity,
    endings: DrawnEndings,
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
    var taps by rememberSaveable(step.id) { mutableStateOf(emptyList<String>()) }
    val play = if (isChecked) EndingsPlay.done(homes) else EndingsPlay(homes, taps)
    val room = DrawnRoom.current()
    val asked = things.getOrNull(play.landed)
    val host = LocalStoryHost.current
    val view = LocalView.current
    val silent = !host.soundsOn()

    val afterTap = { group: String -> if (isLocked) null else play.tap(group) }
    val tap = { next: EndingsPlay ->
        taps = next.taps
        host.sounds?.play(if (next.landed > play.landed) SoundCue.Right else SoundCue.Select, view, silent)
        if (next.isDone) {
            actions.select(LessonAnswer.Activity(assignmentAnswer(next.firstTaps)))
            actions.runPrimary()
        }
    }
    val groups = endings.content.endings
    val pressed by rememberUpdatedState { index: Int ->
        val next = groups.getOrNull(index)?.let { afterTap(it.groupId) }
        next?.let(tap)
        next != null
    }
    LaunchedEffect(host.sounds) { host.sounds?.preload(listOf(SoundCue.Right, SoundCue.Select)) }
    DisposableEffect(actions) {
        actions.takeNumberKeys { pressed(it) }
        onDispose { actions.takeNumberKeys(null) }
    }

    QuestionScene(if (room == DrawnRoom.Tight) 12.dp else 20.dp) {
        if (part.showsScreen) {
            DrawnStrip(step, marking)
            DrawnTask((asked ?: things.last()).ask, content.frame.prompt, room)
        }
        if (part.showsTurn) {
            DrawnPanel(room) {
                Column(
                    Modifier.widthIn(max = WIDEST).fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(if (room == DrawnRoom.Tight) 6.dp else 12.dp),
                ) {
                    AskedCard(things, play.landed, arrives = taps.isNotEmpty() && play.missed.isEmpty(), room)
                    Text(
                        stringResource(R.string.player_tap_the_drawing),
                        Modifier.fillMaxWidth().alpha(if (asked == null) 0f else 1f),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center,
                    )
                    groups.chunked(if (groups.size == THREE) THREE else 2).forEach { row ->
                        Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { ending ->
                                key(ending.groupId) {
                                    EndingTile(
                                        ending = ending,
                                        endings = endings,
                                        label = fields.groups.first { it.id == ending.groupId }.label,
                                        landed = play.landedOn(ending.groupId).map { things[it].shown },
                                        landsNow = taps.lastOrNull() == ending.groupId && play.missed.isEmpty() && !isChecked,
                                        missedAt = play.missed.indexOf(ending.groupId),
                                        isLast = play.missed.lastOrNull() == ending.groupId,
                                        isDone = play.isDone,
                                        isWide = groups.size > THREE,
                                        room = room,
                                        onTap = { afterTap(ending.groupId)?.let(tap) },
                                    )
                                }
                            }
                        }
                    }
                    if (asked != null && play.missed.isNotEmpty()) MissedWhy(asked.why, room)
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
        Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
            val asked = things.getOrNull(index) ?: return@Box
            key(index) {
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
            .semantics(mergeDescendants = true) {}
            .background(MaterialTheme.colorScheme.surface, shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .padding(start = 8.dp, end = 14.dp, top = vertical, bottom = vertical),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        DrawnIcon(asked.shown, ASKED_ICON)
        Text(asked.shown.name, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
    }
}

@Composable
private fun RowScope.EndingTile(
    ending: DrawnBoardEndingsInner,
    endings: DrawnEndings,
    label: String,
    landed: List<NamedIcon>,
    landsNow: Boolean,
    missedAt: Int,
    isLast: Boolean,
    isDone: Boolean,
    isWide: Boolean,
    room: DrawnRoom,
    onTap: () -> Unit,
) {
    val tight = room == DrawnRoom.Tight
    val isMissed = missedAt >= 0
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val edge =
        when {
            landed.isNotEmpty() -> MaterialTheme.zoonk.vizAccent
            isMissed -> MaterialTheme.zoonk.destructive.copy(alpha = 0.5f)
            else -> MaterialTheme.colorScheme.outlineVariant
        }
    val wrong = stringResource(R.string.player_verdict_incorrect)
    val shake = rememberShake(isLast, missedAt)
    val drawingHeight =
        when {
            isWide -> if (tight) 44.dp else 60.dp
            else -> if (tight) 56.dp else 76.dp
        }

    Box(
        Modifier
            .weight(1f)
            .fillMaxHeight()
            .graphicsLayer { translationX = shake().dp.toPx() }
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(2.dp, edge, shape)
            .clickable(enabled = !isDone && !isMissed, role = Role.Button, onClick = onTap)
            .semantics(mergeDescendants = true) { if (isMissed) stateDescription = wrong }
            .padding(horizontal = 4.dp, vertical = 8.dp),
    ) {
        Column(Modifier.fillMaxWidth().fillMaxHeight(), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
            DrawingPart(
                endings.drawing,
                ending.place.toInt(),
                ending.part,
                Modifier.fillMaxWidth().height(drawingHeight).alpha(if (isMissed) 0.4f else 1f),
            )
            val name: @Composable (Modifier, TextAlign) -> Unit = { modifier, align ->
                Text(
                    label,
                    modifier,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold, lineBreak = LineBreak.Heading),
                    textAlign = align,
                )
            }
            if (isWide) {
                Row(
                    Modifier.fillMaxWidth().padding(start = 6.dp),
                    Arrangement.spacedBy(4.dp),
                    Alignment.CenterVertically,
                ) {
                    name(Modifier.weight(1f), TextAlign.Start)
                    Landings(landed, landsNow, isDone, tight)
                }
            } else {
                name(Modifier.fillMaxWidth(), TextAlign.Center)
                Spacer(Modifier.weight(1f))
                Landings(landed, landsNow, isDone, tight)
            }
        }
        if (isMissed) {
            Icon(
                painterResource(R.drawable.ic_close),
                contentDescription = null,
                modifier =
                    Modifier
                        .align(Alignment.TopEnd)
                        .size(CROSS)
                        .background(MaterialTheme.colorScheme.surface, CircleShape)
                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape)
                        .padding(4.dp),
                tint = MaterialTheme.colorScheme.error,
            )
        }
    }
}

/** What landed on an ending, or the dashed place that waits for it. */
@Composable
private fun Landings(
    landed: List<NamedIcon>,
    landsNow: Boolean,
    isDone: Boolean,
    tight: Boolean,
) {
    val size = if (tight) 28.dp else 36.dp
    val accent = MaterialTheme.zoonk.vizAccent
    val waiting = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.4f)
    Row(Modifier.heightIn(min = size), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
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
                        .background(MaterialTheme.zoonk.vizAccentSoft, CircleShape)
                        .border(2.dp, accent, CircleShape)
                        .semantics { contentDescription = thing.name },
                    contentAlignment = Alignment.Center,
                ) { DrawnIcon(thing, size * LANDED_ICON) }
            }
        }
        if (landed.isEmpty() && !isDone) {
            Box(
                Modifier.size(size).drawBehind {
                    val width = 2.dp.toPx()
                    val dash = PathEffect.dashPathEffect(floatArrayOf(width * 2, width * 1.5f))
                    drawCircle(waiting, this.size.minDimension / 2 - width / 2, style = Stroke(width, pathEffect = dash))
                },
            )
        }
    }
}

@Composable
private fun MissedWhy(
    why: String,
    room: DrawnRoom,
) {
    val container = MaterialTheme.colorScheme.errorContainer
    val corner = ZoonkRadius.xl
    Text(
        why,
        Modifier
            .fillMaxWidth()
            .revealWhenShown(why)
            .drawBehind { drawRoundRect(container, cornerRadius = CornerRadius(corner.toPx())) }
            .semantics { liveRegion = LiveRegionMode.Polite }
            .padding(horizontal = 12.dp, vertical = if (room == DrawnRoom.Tight) 4.dp else 8.dp),
        color = MaterialTheme.colorScheme.onErrorContainer,
        style = MaterialTheme.typography.bodyMedium,
    )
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

/** How far to the side a wrong pick is as it says no, in dp. */
@Composable
private fun rememberShake(
    isWrong: Boolean,
    times: Int,
): () -> Float {
    val still = animationsOff()
    val shift = remember { Animatable(0f) }
    LaunchedEffect(isWrong, times) {
        if (isWrong &&
            !still
        ) {
            listOf(-SHAKE, SHAKE, 0f).forEach { shift.animateTo(it, tween(SHAKE_MILLIS, easing = ZoonkMotion.EaseSwing)) }
        }
    }
    return { shift.value }
}

private val WIDEST: Dp = 360.dp
private const val THREE = 3
private val ASKED_ICON = 40.dp
private val CROSS = 24.dp
private val NEXT_RISE = 14.dp
private const val NEXT_WAITS = 250
private val LAND_FALL = 46.dp
private const val LAND_GROWS = 0.2f
private const val LANDED_ICON = 0.72f
private const val SHAKE = 5f
private const val SHAKE_MILLIS = 100
private const val ARRIVE_MILLIS = 400
