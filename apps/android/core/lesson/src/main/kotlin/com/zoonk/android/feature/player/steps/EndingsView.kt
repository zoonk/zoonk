package com.zoonk.android.feature.player.steps

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.toSize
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
import com.zoonk.android.feature.player.drawing.areLong
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.OptionKey
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.missDip
import com.zoonk.android.ui.components.optionKeysShown
import com.zoonk.android.ui.components.pickKey
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.richtext.FeedbackLine
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.plainText
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.DrawnBoardEndingsInner
import kotlinx.coroutines.delay
import kotlinx.serialization.json.Json
import kotlin.math.roundToInt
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
            val saved = BoardProgress.read(kept)
            if (isAnswered) saved else saved.reopened(homes.size)
        }
    val play = if (isChecked) EndingsPlay.done(homes) else EndingsPlay(homes, made)
    // What was in its place already is there when the screen opens, without landing again.
    val opened = remember(step.id) { play.landed }
    val landsNow = play.landed > opened && play.missed.isEmpty()
    val isTight = DrawnRoom.current() == DrawnRoom.Tight
    val asked = things.getOrNull(play.landed)
    val audio = LocalLessonSounds.current
    val view = LocalView.current
    val silent = !audio.soundsOn()
    val askedIcon = remember { IconPlace() }
    var landing by remember { mutableStateOf<Landing?>(null) }
    LaunchedEffect(landing) {
        if (landing == null) return@LaunchedEffect
        delay(RIGHT_MILLIS)
        landing = null
    }

    val afterTap = { group: String -> if (isLocked) null else play.tap(group) }
    val tap = { group: String, next: EndingsPlay ->
        val isRight = next.landed > play.landed
        landing = if (isRight) Landing(group, next.landed, askedIcon.bounds) else null
        if (next.isDone) actions.select(LessonAnswer.Activity(assignmentAnswer(next.made.firstTaps)))
        actions.editPractice(step.id, BoardProgress.KEY, Json.encodeToString(next.made))
        audio.sounds?.play(if (isRight) SoundCue.Right else SoundCue.Select, view, silent)
        if (next.isDone) actions.runPrimary()
    }
    val groups = endings.content.endings
    val pressed by rememberUpdatedState { index: Int ->
        val group = groups.getOrNull(index)?.groupId
        val next = group?.let(afterTap)
        if (next != null) tap(group, next)
        next != null
    }
    LaunchedEffect(audio.sounds) { audio.sounds?.preload(listOf(SoundCue.Right, SoundCue.Select)) }
    DisposableEffect(actions) {
        actions.takeNumberKeys { pressed(it) }
        onDispose { actions.takeNumberKeys(null) }
    }

    FillingColumn(Modifier.fillMaxWidth().layoutId(FillsView), if (isTight) 12.dp else 20.dp) {
        if (part.showsScreen) {
            IdeaStrip(marking, step.marks)
            Column(verticalArrangement = Arrangement.spacedBy(if (isTight) 6.dp else 12.dp)) {
                ContextText(content.frame.prompt.takeUnless { prompt -> things.any { it.ask == prompt } })
                AskedSituation(things, play.landed, arrives = landsNow, isTight, askedIcon)
            }
        }
        if (part.showsTurn) {
            BoxWithConstraints(Modifier.fillMaxWidth().layoutId(FillsView), propagateMinConstraints = true) {
                val isWide = maxWidth >= WIDE * LocalDensity.current.fontScale
                val look = remember(groups, isWide, isTight) { BoardLook(groups, isWide, isTight) }
                EndingRows(look) {
                    groups.forEachIndexed { index, ending ->
                        key(ending.groupId) {
                            val landed = play.landedOn(ending.groupId)
                            EndingRow(
                                ending = ending,
                                drawing = endings.drawing,
                                look = look,
                                label = fields.groups.first { it.id == ending.groupId }.label,
                                number = pickKey(index).takeUnless { play.isDone },
                                isMissed = ending.groupId in play.missed,
                                isRight = landing?.group == ending.groupId || (play.isDone && landed.isNotEmpty()),
                                why = asked?.why?.takeIf { play.missed.lastOrNull() == ending.groupId },
                                isDone = play.isDone,
                                onTap = { afterTap(ending.groupId)?.let { tap(ending.groupId, it) } },
                            ) {
                                if (landed.isNotEmpty()) Landings(landed.map { things[it].shown }, landing, play.landed, look.mark)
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

/** Where the asked situation's icon is, read at a tap; null while its question is on the other page of a spread. */
private class IconPlace {
    var bounds: Rect? = null
}

/** The answer just tapped, right: the [landed]th situation went to [group], from the icon at [from]. */
private data class Landing(
    val group: String,
    val landed: Int,
    val from: Rect?,
)

private enum class EndingLayout { Beside, Long, Words }

/** How the endings are drawn: the more of them, the lower each picture, so the question and all of them fit on a phone. */
private class BoardLook(
    endings: List<DrawnBoardEndingsInner>,
    val isWide: Boolean,
    val isTight: Boolean,
) {
    private val parts = endings.mapNotNull { it.part }

    val layout =
        when {
            parts.size < endings.size -> EndingLayout.Words
            parts.areLong() -> EndingLayout.Long
            else -> EndingLayout.Beside
        }

    val columns =
        when {
            !isWide || layout != EndingLayout.Beside -> 1
            endings.size == THREE -> THREE
            else -> 2
        }

    /** About the room each picture gets. */
    val box =
        when {
            layout == EndingLayout.Long -> DpSize(337.dp, 84.dp)
            endings.size < THREE -> DpSize(190.dp, 128.dp)
            endings.size == THREE -> DpSize(190.dp, 104.dp)
            else -> DpSize(160.dp, 74.dp)
        }

    val leastPicture =
        when {
            layout == EndingLayout.Long -> if (isWide) 72.dp else tight(36.dp, 44.dp)
            endings.size < THREE -> if (isWide) 160.dp else 88.dp
            isWide -> 112.dp
            endings.size == THREE -> tight(60.dp, 72.dp)
            else -> tight(44.dp, 52.dp)
        }

    /** Past this height the rows would only grow emptier. */
    val mostHeight =
        when {
            layout == EndingLayout.Long -> 420.dp
            endings.size < THREE -> 320.dp
            endings.size == THREE -> 464.dp
            else -> 512.dp
        }

    val gap = tight(6.dp, 8.dp)
    val mark = tight(28.dp, 32.dp)
    val padding =
        PaddingValues(
            horizontal = if (layout == EndingLayout.Words) 16.dp else 12.dp,
            vertical = if (layout == EndingLayout.Words) 10.dp else tight(8.dp, 12.dp),
        )

    private fun tight(
        tight: Dp,
        roomy: Dp,
    ): Dp = if (isTight) tight else roomy
}

/**
 * What's asked about is part of the page, since only an answer can be pressed. Every situation keeps its room, so the answers hold
 * still from one to the next.
 */
@Composable
private fun AskedSituation(
    things: List<AskedThing>,
    index: Int,
    arrives: Boolean,
    isTight: Boolean,
    iconPlace: IconPlace,
) {
    // The last one stays with its question once everything is in place.
    val at = index.coerceAtMost(things.lastIndex)
    val asked = things.getOrNull(at) ?: return
    val said = joinSentences(plainText(asked.shown.name), plainText(asked.ask))

    // With large text the answers can be a scroll below, and the next question comes in up here.
    val comesIntoSight = if (arrives && index == at) Modifier.revealWhenShown(at) else Modifier
    Box(Modifier.fillMaxWidth().then(comesIntoSight)) {
        things.forEach { Situation(it, isTight, Modifier.reservesRoom()) }
        // One place that changes, so each new situation is said with its question.
        Box(
            Modifier.semantics(mergeDescendants = true) {
                liveRegion = LiveRegionMode.Polite
                contentDescription = said
            },
        ) {
            key(at) {
                val shown = rememberArrival(arrives, ZoonkMotion.EaseSpring, ZoonkMotion.QUICK_MILLIS)
                Situation(
                    asked,
                    isTight,
                    icon =
                        Modifier.onGloballyPositioned { iconPlace.bounds = it.frame() }.graphicsLayer {
                            alpha = shown().coerceIn(0f, 1f)
                            scaleX = SETTLES_FROM + (1 - SETTLES_FROM) * shown()
                            scaleY = scaleX
                        },
                )
            }
        }
    }
}

@Composable
private fun Situation(
    asked: AskedThing,
    isTight: Boolean,
    modifier: Modifier = Modifier,
    icon: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(if (isTight) 4.dp else 10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            DrawnIcon(asked.shown, if (isTight) 40.dp else 56.dp, Modifier.offset(x = -ICON_OUT).then(icon))
            RichInlineText(
                asked.shown.name,
                style = if (isTight) MaterialTheme.typography.bodyLarge else MaterialTheme.zoonkType.lessonText.copy(lineHeight = 25.sp),
            )
        }
        QuestionTitle(asked.ask)
    }
}

/**
 * On a phone the endings share the height that's left, and one with more to say takes its room from the others. On a wide pane, and
 * with words only, each is as high as it needs.
 */
@Composable
private fun EndingRows(
    look: BoardLook,
    rows: @Composable () -> Unit,
) {
    Layout(rows, Modifier.semantics { isTraversalGroup = true }) { measurables, constraints ->
        val gap = look.gap.roundToPx()
        val width = (constraints.maxWidth - gap * (look.columns - 1)) / look.columns
        val needs = measurables.map { it.minIntrinsicHeight(width) }
        val heights =
            when {
                look.isWide && look.layout != EndingLayout.Words -> {
                    needs.map { needs.max() }
                }

                look.layout == EndingLayout.Words -> {
                    needs
                }

                else -> {
                    val room = minOf(constraints.minHeight, (look.mostHeight * fontScale).roundToPx())
                    sharedHeights(needs, room - gap * (needs.size - 1))
                }
            }
        val placed = measurables.mapIndexed { index, row -> row.measure(Constraints.fixed(width, heights[index])) }
        val lines = placed.chunked(look.columns)

        layout(constraints.maxWidth, constraints.constrainHeight(lines.sumOf { it.first().height } + gap * (lines.size - 1))) {
            var y = 0
            lines.forEach { line ->
                line.forEachIndexed { column, row -> row.placeRelative(column * (width + gap), y) }
                y += line.first().height + gap
            }
        }
    }
}

/** The same height for each, except for one that [needs] more. */
private fun sharedHeights(
    needs: List<Int>,
    room: Int,
): List<Int> {
    var share = room / needs.size
    while (true) {
        val larger = needs.filter { it > share }
        if (larger.isEmpty() || larger.size == needs.size) break
        val left = (room - larger.sum()) / (needs.size - larger.size)
        if (left >= share) break
        share = left
    }
    return needs.map { maxOf(it, share) }
}

@Composable
private fun EndingRow(
    ending: DrawnBoardEndingsInner,
    drawing: Drawing,
    look: BoardLook,
    label: String,
    number: Int?,
    isMissed: Boolean,
    isRight: Boolean,
    /** Why the tap just made was wrong, said where it was made. */
    why: String?,
    isDone: Boolean,
    onTap: () -> Unit,
    marks: @Composable () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val result =
        when {
            isMissed -> AnswerResult.Wrong
            isRight -> AnswerResult.Right
            else -> null
        }
    val tone = answerTone(picked = false, result)
    val wrong = stringResource(R.string.player_verdict_incorrect)
    val dip = missDip(isMissed)
    val touches = remember { MutableInteractionSource() }

    Box(
        Modifier
            .graphicsLayer {
                scaleX = dip()
                scaleY = dip()
            }.clickable(touches, indication = null, enabled = !isDone && !isMissed, role = Role.Button, onClick = onTap)
            .semantics(mergeDescendants = true) {
                if (isMissed) stateDescription = wrong
                if (why != null) liveRegion = LiveRegionMode.Polite
            },
        propagateMinConstraints = true,
    ) {
        // Its own layer, so the shape cuts the ripple but never a mark on its way in.
        Box(
            Modifier
                .matchParentSize()
                .clip(shape)
                .background(MaterialTheme.colorScheme.surface)
                .background(tone.container)
                .border(tone.border, shape)
                .indication(touches, ripple()),
        )
        Box(Modifier.padding(look.padding), propagateMinConstraints = true) {
            // Under why a tap was wrong, so the row stays as tall as it was.
            EndingParts(look, label, number, if (why == null) Modifier else Modifier.reservesRoom(), marks) {
                ending.part?.let { part ->
                    DrawingPart(drawing, ending.place.toInt(), part, look.box, Modifier.fillMaxSize().alpha(if (isMissed) FADED else 1f))
                }
            }
            if (why != null) {
                Column(Modifier.revealWhenShown(why), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(Modifier.heightIn(min = look.mark), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            EndingName(label, look, Modifier.weight(1f, fill = false))
                            Box(Modifier.padding(top = (-look.markOver()).coerceAtLeast(0.dp))) { marks() }
                        }
                        Box(Modifier.padding(top = look.nameTop())) {
                            LineMarker(nameStyle()) {
                                Icon(painterResource(R.drawable.ic_close), null, Modifier.size(16.dp), MaterialTheme.colorScheme.error)
                            }
                        }
                    }
                    NotQuite(why)
                }
            }
        }
    }
}

/** An ending's name, at the row's top start whatever the row says, what landed on it, and its picture. */
@Composable
private fun EndingParts(
    look: BoardLook,
    label: String,
    number: Int?,
    modifier: Modifier,
    marks: @Composable () -> Unit,
    picture: @Composable () -> Unit,
) {
    val key = @Composable {
        if (optionKeysShown()) {
            Box(Modifier.padding(top = look.nameTop())) {
                LineMarker(nameStyle()) { OptionKey(number ?: 0, picked = false, if (number == null) Modifier.alpha(0f) else Modifier) }
            }
        }
    }
    val nameLine = @Composable { line: Modifier ->
        Row(line.heightIn(min = look.mark), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            key()
            EndingName(label, look, Modifier.weight(1f, fill = false))
            Box(Modifier.padding(top = (-look.markOver()).coerceAtLeast(0.dp))) { marks() }
        }
    }
    val least = look.leastPicture * LocalDensity.current.fontScale

    when {
        look.layout == EndingLayout.Words -> {
            nameLine(modifier)
        }

        look.layout == EndingLayout.Long && look.isWide -> {
            Row(modifier, horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                nameLine(Modifier.weight(1f))
                Box(Modifier.width(WIDE_PICTURE).heightIn(min = least).fillMaxHeight()) { picture() }
            }
        }

        look.layout == EndingLayout.Long || look.isWide -> {
            Column(modifier, verticalArrangement = Arrangement.spacedBy(if (look.isWide) 8.dp else 4.dp)) {
                nameLine(Modifier.fillMaxWidth())
                Box(Modifier.fillMaxWidth().weight(1f).heightIn(min = least)) { picture() }
            }
        }

        else -> {
            BesideName(
                name = {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        key()
                        EndingName(label, look)
                    }
                },
                marks = marks,
                picture = picture,
                least = least,
                modifier = modifier,
            )
        }
    }
}

/** A picture at the row's end, with what landed under the name; it goes under a name with a word too long for the row. */
@Composable
private fun BesideName(
    name: @Composable () -> Unit,
    marks: @Composable () -> Unit,
    picture: @Composable () -> Unit,
    least: Dp,
    modifier: Modifier,
) {
    Layout(
        listOf({
            Box { name() }
        }, { Box { marks() } }, { Box(propagateMinConstraints = true) { picture() } }),
        modifier,
    ) { parts, constraints ->
        val (nameOf, marksOf, pictureOf) = parts.map { it.single() }
        val width = constraints.maxWidth
        val (across, down) = 12.dp.roundToPx() to 8.dp.roundToPx()
        val beside = minOf(WIDEST_BESIDE.roundToPx(), (width * MOST_BESIDE).roundToInt())
        val loose = Constraints(maxWidth = width)
        val landed = marksOf.measure(loose)
        val isUnder =
            maxOf(nameOf.minIntrinsicWidth(Constraints.Infinity), marksOf.maxIntrinsicWidth(Constraints.Infinity)) > width - across - beside
        val named = nameOf.measure(if (isUnder) loose else Constraints(maxWidth = width - across - beside))
        val words = named.height + if (landed.height > 0) down + landed.height else 0
        val taken = if (isUnder) words + down else 0
        val height = maxOf(constraints.minHeight, words, taken + least.roundToPx())
        val drawn = pictureOf.measure(Constraints.fixed(if (isUnder) width else beside, height - taken))

        layout(width, height) {
            named.placeRelative(0, 0)
            landed.placeRelative(0, if (isUnder) named.height + down else height - landed.height)
            drawn.placeRelative(width - drawn.width, taken)
        }
    }
}

@Composable
private fun EndingName(
    label: String,
    look: BoardLook,
    modifier: Modifier = Modifier,
) = RichInlineText(label, modifier.padding(top = look.nameTop()), style = nameStyle())

/** How much higher a mark is than a name's line, on each side: below zero once large text is the higher one. */
@Composable
private fun BoardLook.markOver(): Dp = (mark - with(LocalDensity.current) { nameStyle().lineHeight.toDp() }) / 2

/** Centers a name's first line on a mark beside it. */
@Composable
private fun BoardLook.nameTop(): Dp = markOver().coerceAtLeast(0.dp)

@Composable
private fun nameStyle() = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold, lineBreak = LineBreak.Heading)

/** What landed on an ending, each over the last one's edge. */
@Composable
private fun Landings(
    landed: List<NamedIcon>,
    landing: Landing?,
    /** How many are in their places on the whole board. */
    count: Int,
    size: Dp,
) = Row(horizontalArrangement = Arrangement.spacedBy(-LANDED_OVER)) {
    landed.forEachIndexed { index, thing ->
        key(thing.name) {
            val lands = landing?.landed == count && index == landed.lastIndex
            Box(
                Modifier
                    .landsFrom(landing?.from.takeIf { lands }, lands)
                    .size(size)
                    .background(MaterialTheme.colorScheme.surface, CircleShape)
                    .border(answerTone(picked = false, AnswerResult.Right).border, CircleShape)
                    .semantics { contentDescription = thing.name },
                contentAlignment = Alignment.Center,
            ) { DrawnIcon(thing, size * LANDED_ICON) }
        }
    }
}

/** Travels once from where it was asked about to its place, or settles in there when that's on the other page of a spread. */
@Composable
private fun Modifier.landsFrom(
    from: Rect?,
    lands: Boolean,
): Modifier {
    val start = remember { from }
    val arrival = rememberArrival(lands, if (start == null) ZoonkMotion.EaseSpring else ZoonkMotion.EaseOut)
    var way by remember { mutableStateOf(if (start == null) Offset.Zero else null) }

    // Read once the layout is done: while a new mark is being placed, its own place can still change.
    return onGloballyPositioned { if (start != null && way == null) way = start.center - it.frame().center }.graphicsLayer {
        val (x, y) = way ?: Offset.Zero
        val left = 1 - arrival()
        val grows = if (start == null) SETTLES_FROM else start.width / size.width
        translationX = x * left
        translationY = y * left
        scaleX = 1 + (grows - 1) * left
        scaleY = scaleX
        alpha = if (way == null) 0f else 1f
    }
}

private fun LayoutCoordinates.frame() = Rect(positionInRoot(), size.toSize())

/** From 0 to 1 once as it comes in, or 1 at once for what was already there. */
@Composable
private fun rememberArrival(
    arrives: Boolean,
    easing: Easing,
    waits: Int = 0,
): () -> Float {
    val still = animationsOff()
    val shown = remember { Animatable(if (arrives && !still) 0f else 1f) }
    LaunchedEffect(Unit) { shown.animateTo(1f, tween(SETTLE_MILLIS, waits, easing)) }
    return { shown.value }
}

private const val THREE = 3

/** An icon's art starts inside its box, so this lines it up with the words under it. */
private val ICON_OUT = 2.dp

/** How wide the endings have to be, at the default text size, to go side by side. */
private val WIDE = 520.dp
private val WIDEST_BESIDE = 190.dp
private const val MOST_BESIDE = 0.58f
private val WIDE_PICTURE = 320.dp
private val LANDED_OVER = 8.dp
private const val LANDED_ICON = 0.69f
private const val FADED = 0.4f
private const val SETTLES_FROM = 0.5f
private const val SETTLE_MILLIS = 650

/** How long an answer stays marked right before it's an answer to the next question like the others. */
private const val RIGHT_MILLIS = 1200L

@Composable
private fun NotQuite(reason: String) =
    FeedbackLine(
        R.string.activities_solver_not_quite,
        itemLine(reason),
        label = SpanStyle(color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold),
        style = MaterialTheme.typography.bodyMedium,
    )
