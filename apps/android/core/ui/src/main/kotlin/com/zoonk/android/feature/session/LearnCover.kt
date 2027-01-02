package com.zoonk.android.feature.session

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.FrequencyChip
import com.zoonk.android.feature.player.steps.LessonIconImage
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ROW_PICTURE_SIZE
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.busyClickable
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.keyboardRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.chip
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonIcon
import kotlin.math.sin
import androidx.compose.ui.graphics.drawscope.rotate as rotateDrawing

data class Cover(
    val title: String,
    val line: String,
    val kind: LearnKind?,
    val picture: LessonIcon? = null,
    val held: Boolean = false,
)

@Composable
fun Cover.startLabel() = stringResource(if (kind == LearnKind.Challenge) R.string.story_fight else R.string.session_next_start)

data class CoverAction(
    val label: String,
    val onClick: () -> Unit,
    val busy: Boolean = false,
    val enabled: Boolean = true,
)

/** Whether a cover is one card, which it is where its shelf has room. */
private val LocalCoverCard = compositionLocalOf { false }

private val SHELF_ROOM = 512.dp
private val SHELF_GAP = 16.dp
private val COVER_WIDTH = 480.dp

/** The least a card takes beside the cover, and under it, where four still make one row. */
private val CARD_BESIDE = 168.dp
private val CARD_UNDER = 116.dp

/**
 * What's next with the rest of its stage. On a phone the lessons are rows under the cover; where there's room each is
 * a card, beside the cover when they all fit there and in a row under it when they don't.
 */
@Composable
fun CoverShelf(
    lessons: List<StageLesson>,
    modifier: Modifier = Modifier,
    cover: (@Composable () -> Unit)? = null,
) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val scale = LocalDensity.current.fontScale.coerceAtLeast(1f)
        val isCards = maxWidth >= SHELF_ROOM * scale
        ShelfLayout(scale, isCards, hasCover = cover != null) {
            // In one place whatever the width, so a sheet it opened stays open as the window unfolds.
            if (cover != null) {
                Box(propagateMinConstraints = true) { CompositionLocalProvider(LocalCoverCard provides isCards, content = cover) }
            }
            if (isCards) {
                for (lesson in lessons) LessonCard(lesson)
            } else if (lessons.isNotEmpty()) {
                StageRows(lessons)
            }
        }
    }
}

/** The cover first, then the lessons. As cards, past the least each needs, the cover grows as two of them do. */
@Composable
private fun ShelfLayout(
    scale: Float,
    isCards: Boolean,
    hasCover: Boolean,
    content: @Composable () -> Unit,
) {
    Layout(content) { parts, constraints ->
        val gap = SHELF_GAP.roundToPx()
        val width = constraints.maxWidth
        val cover = parts.firstOrNull().takeIf { hasCover }
        val cards = if (hasCover) parts.drop(1) else parts
        val besides = (CARD_BESIDE * scale).roundToPx()
        val spare = width - (COVER_WIDTH * scale).roundToPx() - cards.size * (besides + gap)
        val rows =
            if (!isCards) {
                parts.map { listOf(it to width) }
            } else if (cover != null && cards.isNotEmpty() && spare >= 0) {
                val card = besides + spare / (cards.size + 2)
                listOf(listOf(cover to width - cards.size * (card + gap)) + cards.map { it to card })
            } else {
                val fit = (width + gap) / ((CARD_UNDER * scale).roundToPx() + gap)
                val columns = minOf(cards.size, fit).coerceAtLeast(1)
                val card = (width - gap * (columns - 1)) / columns
                listOfNotNull(cover?.let { listOf(it to width) }) + cards.chunked(columns) { row -> row.map { it to card } }
            }
        val placed =
            rows.map { row ->
                val height = if (row.size == 1) null else row.maxOf { (part, partWidth) -> part.maxIntrinsicHeight(partWidth) }
                row.map { (part, partWidth) ->
                    part.measure(if (height == null) Constraints.fixedWidth(partWidth) else Constraints.fixed(partWidth, height))
                }
            }
        layout(width, placed.sumOf { it.first().height } + gap * (placed.size - 1).coerceAtLeast(0)) {
            var y = 0
            for (row in placed) {
                var x = 0
                for (part in row) {
                    part.placeRelative(x, y)
                    x += part.width + gap
                }
                y += row.first().height + gap
            }
        }
    }
}

/** The picture's part of the card. */
private val CARD_ART = 208.dp
private val CARD_PADDING = 32.dp

/** The most a card's words take. */
private val CARD_WORDS = 512.dp

/**
 * [note] goes under the actions: what a press couldn't do, or that it's still on its way. "Asked a lot" sits on the
 * picture's corner, where it takes no line from what's under it.
 */
@Composable
fun LearnCover(
    cover: Cover,
    action: CoverAction?,
    modifier: Modifier = Modifier,
    second: CoverAction? = null,
    progress: Float? = null,
    askedOften: Boolean = false,
    note: (@Composable () -> Unit)? = null,
) {
    if (LocalCoverCard.current) {
        // The words stand on the card's lower edge, so the action keeps its place whatever the name's length.
        Box(
            modifier.fillMaxWidth().clip(RoundedCornerShape(ZoonkRadius.xl)).heightIn(min = 224.dp),
            contentAlignment = Alignment.BottomStart,
        ) {
            CoverArt(cover, Modifier.matchParentSize(), progress, size = 160.dp, width = CARD_ART, tilt = STICKER_TILT)
            Column(
                Modifier
                    .padding(start = CARD_PADDING, top = CARD_PADDING, end = CARD_ART, bottom = CARD_PADDING)
                    .widthIn(max = CARD_WORDS),
            ) {
                CoverWords(cover, isCard = true)
                if (action != null) {
                    Spacer(Modifier.height(20.dp))
                    CoverActions(action, second, least = 192.dp)
                }
                note?.invoke()
            }
            if (askedOften) CoverTag(Modifier.align(Alignment.TopEnd).padding(12.dp))
        }
        return
    }

    val height =
        with(LocalDensity.current) {
            (
                LocalWindowInfo.current.containerSize.height
                    .toDp() * 0.18f
            ).coerceIn(104.dp, 152.dp)
        }
    Column(modifier.fillMaxWidth()) {
        Box {
            CoverArt(
                cover,
                Modifier.bleed(pageMargin()).fillMaxWidth().height(height),
                progress,
                size = minOf(112.dp, height * 0.82f),
                tilt = STICKER_TILT,
            )
            if (askedOften) CoverTag(Modifier.align(Alignment.TopEnd).padding(vertical = 12.dp))
        }
        Spacer(Modifier.height(16.dp))
        CoverWords(cover, isCard = false)
        if (action != null) {
            Spacer(Modifier.height(14.dp))
            CoverActions(action, second)
        }
        note?.invoke()
    }
}

@Composable
private fun CoverTag(modifier: Modifier) {
    FrequencyChip(modifier.background(MaterialTheme.colorScheme.surface, MaterialTheme.shapes.chip))
}

@Composable
private fun CoverWords(
    cover: Cover,
    isCard: Boolean,
) {
    WholeWordsText(
        cover.title,
        modifier = Modifier.semantics { heading() },
        style = if (isCard) MaterialTheme.typography.headlineSmall else MaterialTheme.zoonkType.sheetTitle,
    )
    if (cover.line.isEmpty()) return
    Text(
        cover.line,
        Modifier.fillMaxWidth().padding(top = if (isCard) 8.dp else 4.dp),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = if (isCard) MaterialTheme.typography.bodyLarge else MaterialTheme.typography.bodyMedium,
        overflow = TextOverflow.Ellipsis,
        maxLines =
            when {
                LocalDensity.current.fontScale > 1f -> Int.MAX_VALUE
                isCard -> 3
                else -> 2
            },
        // On a phone the action under it holds its place from one cover to the next.
        minLines = if (isCard) 1 else 2,
    )
}

/** Across the cover, or from [least] on, only as wide as the labels need. Two share a line while both labels fit it, evenly unless one needs more. */
@Composable
private fun CoverActions(
    action: CoverAction,
    second: CoverAction?,
    least: Dp? = null,
) {
    Layout(
        content = {
            second?.let {
                OutlinedButton(it.onClick, enabled = it.enabled, busy = it.busy, size = ButtonSize.Large) {
                    Text(it.label, textAlign = TextAlign.Center)
                }
            }
            Button(action.onClick, enabled = action.enabled, busy = action.busy, size = ButtonSize.Large) {
                Text(action.label, textAlign = TextAlign.Center)
            }
        },
    ) { buttons, constraints ->
        val gap = 8.dp.roundToPx()
        val needs = buttons.map { it.maxIntrinsicWidth(Constraints.Infinity) }
        val line = needs.sum() + gap * (buttons.size - 1)
        val width =
            if (least == null) constraints.maxWidth else line.coerceAtLeast(least.roundToPx()).coerceAtMost(constraints.maxWidth)
        val beside = buttons.size == 2 && line <= width
        val room = width - gap
        val first = if (beside) (room / 2).coerceIn(needs.first(), room - needs.last()) else width
        val widths = if (beside) listOf(first, room - first) else buttons.map { width }
        val placed = buttons.mapIndexed { index, button -> button.measure(Constraints.fixedWidth(widths[index])) }
        val height = if (beside) placed.maxOf { it.height } else placed.sumOf { it.height } + gap * (placed.size - 1)
        layout(width, height) {
            placed.first().placeRelative(0, 0)
            if (placed.size == 2) placed.last().placeRelative(if (beside) first + gap else 0, height - placed.last().height)
        }
    }
}

/** A lesson's picture is a sticker, put down by hand on its cover. */
private const val STICKER_TILT = 6f

/** [width] is the part of it the picture stands in, at its end; without it, all of it. */
@Composable
internal fun CoverArt(
    cover: Cover,
    modifier: Modifier,
    progress: Float? = null,
    size: Dp = 112.dp,
    width: Dp? = null,
    tilt: Float = 0f,
) {
    val colors = MaterialTheme.colorScheme
    val kind = cover.kind
    val tint =
        when {
            cover.held -> colors.surfaceContainerHighest.copy(alpha = 0.6f)
            kind == LearnKind.Challenge -> MaterialTheme.zoonk.trickster.copy(alpha = 0.13f)
            kind == null || kind == LearnKind.Lesson -> colors.tertiary.copy(alpha = 0.14f)
            else -> kind.color.copy(alpha = 0.15f)
        }
    Box(modifier.background(tint)) {
        if (width != null && !cover.held) CoverPaper(cover, Modifier.matchParentSize())
        Box(
            Modifier.align(Alignment.CenterEnd).then(if (width == null) Modifier.fillMaxWidth() else Modifier.width(width)),
            contentAlignment = Alignment.Center,
        ) {
            when (kind) {
                LearnKind.Lesson -> {
                    if (cover.picture == null) {
                        Icon(
                            painterResource(kind.icon),
                            null,
                            Modifier.size(size * MARK),
                            tint = if (cover.held) kind.color else colors.tertiary,
                        )
                    } else {
                        Box(Modifier.rotate(tilt)) { LessonPicture(cover.picture, size, cover.held) }
                    }
                }

                LearnKind.Challenge -> {
                    Trickster(Modifier.size(size), face = true)
                }

                null -> {
                    Icon(painterResource(R.drawable.ic_flag), null, Modifier.size(size * WIDE_MARK), tint = colors.tertiary)
                }

                else -> {
                    val share = if (kind == LearnKind.Conversation) WIDE_MARK else MARK
                    Icon(painterResource(kind.icon), null, Modifier.size(size * share), tint = kind.color)
                }
            }
        }
        if (progress != null) Meter(progress, Modifier.align(Alignment.BottomCenter), height = 4.dp)
    }
}

private val PAPER_STEP = 75.dp
private const val PAPER_TILT = -12f

private val PAPER_FADE = 80.dp

/** A narrower card has room for a copy or two, which look like smudges. */
private val PAPER_LEAST_WIDTH = 960.dp

/**
 * A cover's own mark, over and over, as wrapping paper: faint, and only in the room a wide card has left between its
 * words and its picture.
 */
@Composable
private fun CoverPaper(
    cover: Cover,
    modifier: Modifier,
) {
    val mark = rememberGraphicsLayer()
    val size = if (cover.picture == null) 46.dp else 60.dp
    // Drawn once into its layer, which the paper then copies.
    Box(Modifier.size(size).drawWithContent { mark.record { this@drawWithContent.drawContent() } }) {
        val ink = MaterialTheme.colorScheme.tertiary
        when (val kind = cover.kind) {
            LearnKind.Challenge -> {
                Trickster(Modifier.size(size), face = true)
            }

            null -> {
                Icon(painterResource(R.drawable.ic_flag), null, Modifier.size(size), tint = ink)
            }

            LearnKind.Lesson -> {
                cover.picture?.let { LessonIconImage(it, size, ink = ink) }
                    ?: Icon(painterResource(kind.icon), null, Modifier.size(size), tint = ink)
            }

            else -> {
                Icon(painterResource(kind.icon), null, Modifier.size(size), tint = kind.color)
            }
        }
    }
    Canvas(modifier.graphicsLayer(alpha = 0.18f, compositingStrategy = CompositingStrategy.Offscreen)) {
        if (this.size.width < PAPER_LEAST_WIDTH.toPx()) return@Canvas
        val end = this.size.width - CARD_ART.toPx()
        val start = (CARD_PADDING + CARD_WORDS).toPx()
        val fade = PAPER_FADE.toPx()
        val step = PAPER_STEP.toPx()
        // Tilted, the rows start before the card's corner and run past the opposite one.
        val rise = sin(Math.toRadians(-PAPER_TILT.toDouble())).toFloat()
        val columns = (-this.size.height * rise / step).toInt() - 1..(this.size.width / step).toInt() + 1
        val rows = -1..((this.size.width * rise + this.size.height) / step).toInt() + 1
        val inset = (step - size.toPx()) / 2
        rotateDrawing(PAPER_TILT, Offset.Zero) {
            for (row in rows) {
                for (column in columns) {
                    if ((row + column) % 2 == 0) translate(column * step + inset, row * step + inset) { drawLayer(mark) }
                }
            }
        }
        val clear = Color.Transparent
        drawRect(
            Brush.horizontalGradient(listOf(clear, Color.Black), start, start + fade),
            blendMode = BlendMode.DstIn,
        )
        drawRect(Brush.horizontalGradient(listOf(Color.Black, clear), end - fade, end), blendMode = BlendMode.DstIn)
    }
}

/** A mark's share of the room a picture takes; a flag's and a call's ink fills less of its own. */
private const val MARK = 0.5f
private const val WIDE_MARK = 0.57f

@Composable
fun LessonPicture(
    picture: LessonIcon?,
    size: Dp,
    outline: Boolean,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    if (picture == null) {
        Box(Modifier.size(size), contentAlignment = Alignment.Center) {
            Icon(
                painterResource(LearnKind.Lesson.icon),
                null,
                Modifier.size((size * MARK).coerceIn(16.dp, 56.dp)),
                tint = LearnKind.Lesson.color,
            )
        }
    } else {
        LessonIconImage(picture, size, ink = ink.takeIf { outline })
    }
}

/** A stop in a list: a lesson by its picture, and what isn't one, such as a set to play, by its kind's mark. */
@Composable
fun StopPicture(
    kind: LearnKind,
    picture: LessonIcon?,
    size: Dp,
    outline: Boolean,
) {
    when (kind) {
        LearnKind.Lesson -> LessonPicture(picture, size, outline)
        LearnKind.Challenge -> Trickster(Modifier.size(size), face = true)
        else -> Box(Modifier.size(size), contentAlignment = Alignment.Center) { KindMark(kind) }
    }
}

/** A lesson of a stage, or what isn't one, such as a fight, which goes by its kind's mark. */
data class StageLesson(
    val title: String,
    val picture: LessonIcon?,
    val done: Boolean,
    val kind: LearnKind = LearnKind.Lesson,
    /** At the row's end, such as the stage a fight left to win follows. */
    val detail: String? = null,
    val busy: Boolean = false,
    /** Done without being studied, since the learner already knew it. */
    val known: Boolean = false,
    val onClick: (() -> Unit)? = null,
) {
    val outlined get() = !done || known
}

@Composable
private fun StageLesson.spokenState(): String? =
    when {
        known -> stringResource(R.string.plan_skipped)
        done -> stringResource(R.string.plan_done)
        else -> null
    }

@Composable
private fun OverMark(
    known: Boolean,
    modifier: Modifier = Modifier,
) {
    if (known) StatusMark(MarkStatus.Skipped, modifier) else DoneMark(modifier)
}

@Composable
private fun StageRows(lessons: List<StageLesson>) {
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        for (lesson in lessons) {
            ListRow(
                headline = {
                    Text(lesson.title, color = if (lesson.done) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified)
                },
                leading = { StopPicture(lesson.kind, lesson.picture, ROW_PICTURE_SIZE, outline = lesson.outlined) },
                stateDescription = lesson.spokenState(),
                meta = lesson.detail?.let { { Text(it) } },
                trailing =
                    if (lesson.done) {
                        { OverMark(lesson.known, Modifier.offset(x = 3.dp * glyphScale())) }
                    } else {
                        null
                    },
                chevron = false,
                busy = lesson.busy,
                onClick = lesson.onClick,
            )
        }
    }
}

private val CARD_PICTURE = 96.dp

/** A lesson as a card: its picture, its name and, in the corner, what its row has at its end. */
@Composable
private fun LessonCard(lesson: StageLesson) {
    val colors = MaterialTheme.colorScheme
    val spoken = lesson.spokenState()
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Box(
        Modifier
            .then(if (lesson.onClick == null) Modifier else Modifier.keyboardRing(shape))
            .clip(shape)
            .background(colors.surfaceContainerHigh.copy(alpha = 0.7f))
            .then(lesson.onClick?.let { Modifier.busyClickable(lesson.busy, onClick = it) } ?: Modifier)
            .semantics(mergeDescendants = true) { spoken?.let { stateDescription = it } },
    ) {
        Column(
            Modifier.fillMaxWidth().padding(start = 12.dp, top = 32.dp, end = 12.dp, bottom = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(Modifier.size(CARD_PICTURE), contentAlignment = Alignment.Center) {
                when (lesson.kind) {
                    LearnKind.Lesson -> LessonPicture(lesson.picture, CARD_PICTURE, lesson.outlined)
                    LearnKind.Challenge -> Trickster(Modifier.size(CARD_PICTURE), face = true)
                    else -> Icon(painterResource(lesson.kind.icon), null, Modifier.size(CARD_PICTURE * MARK), tint = lesson.kind.color)
                }
            }
            Text(
                lesson.title,
                Modifier.padding(top = 18.dp),
                color = if (lesson.done) colors.onSurfaceVariant else Color.Unspecified,
                style = if (lesson.done) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.titleSmall,
                textAlign = TextAlign.Center,
            )
        }
        Box(Modifier.align(Alignment.TopEnd).padding(14.dp)) {
            BusyContent(lesson.busy) {
                // A lesson that's waiting still keeps the room its spinner takes.
                Box(Modifier.defaultMinSize(16.dp, 16.dp), contentAlignment = Alignment.CenterEnd) {
                    if (lesson.done) OverMark(lesson.known)
                    lesson.detail?.let { Text(it, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    }
}

@Composable
fun PathStop.cover(): Cover {
    val description =
        when (kind) {
            StopKind.Trickster -> {
                stringResource(R.string.learn_trickster_line)
            }

            StopKind.Review -> {
                questions?.let { pluralStringResource(R.plurals.learn_review_line, it, it) }
            }

            StopKind.Mock, StopKind.Test, StopKind.Essay -> {
                listOfNotNull(
                    minutes?.let {
                        formatMinutes(it, currentLocale())
                    },
                    stopQuestionCount(this),
                ).factsLine()
            }

            else -> {
                line ?: stopLine(this)
            }
        }
    return Cover(stopTitle(this), description.orEmpty(), kind.learnKind, picture, held = hold != null)
}
