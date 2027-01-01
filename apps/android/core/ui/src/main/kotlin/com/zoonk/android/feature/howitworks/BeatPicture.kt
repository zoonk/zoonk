package com.zoonk.android.feature.howitworks

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.setup.LocalSetupBuddy
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.zoonk

@Composable
internal fun BeatPicture(
    beat: Beat,
    facts: StoryFacts,
    turned: Boolean,
) {
    val buddy = LocalSetupBuddy.current ?: BuddyLook()

    when (beat) {
        Beat.Order -> {
            Stage(card(turned) { WorthList(facts.worth, SORT_MILLIS) }, becomes = true, cardAfterMillis = SORT_MILLIS) {
                SubjectPile(facts.subjects, sorted = if (turned) facts.worth.withRows().map { it.name } else emptyList())
            }
        }

        Beat.Do -> {
            Stage(card(turned) { PilesCard() }) { VideoPlayer(covered = turned) }
        }

        Beat.Returns -> {
            Stage(card(turned) { ReturnsCard() }) { MissedQuestion() }
        }

        Beat.Place -> {
            Stage(card(turned) { RoadCard(buddy) }, becomes = true) { WeekAway(buddy) }
        }

        Beat.Situations -> {
            Stage(card(turned) { LessonsCard(SITUATIONS.map { stringResource(it) }) }) { WordCards() }
        }

        Beat.Speak -> {
            Stage(card(turned) { TalkCard() }) { DayWall() }
        }

        Beat.Words -> {
            Stage(card(turned) { WordReturnsCard() }) { FadingWords() }
        }

        Beat.Start -> {
            Stage(card(turned) { LessonsCard(listOfNotNull(facts.firstLesson)) }) { BrowserTabs() }
        }
    }
}

private fun card(
    turned: Boolean,
    content: @Composable ColumnScope.() -> Unit,
) = content.takeIf { turned }

@Composable
private fun LessonsCard(names: List<String>) {
    Column(Modifier.padding(0.7.em), verticalArrangement = Arrangement.spacedBy(0.15.em)) {
        LESSON_LINES.forEachIndexed { index, share ->
            val next = index == 0
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(
                        if (next) MaterialTheme.colorScheme.surfaceContainerHigh else Color.Transparent,
                        RoundedCornerShape(0.6.em),
                    ).padding(horizontal = 0.8.em, vertical = if (next) 0.9.em else 0.7.em),
                horizontalArrangement = Arrangement.spacedBy(0.8.em),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PlaceDot(next)
                val name = names.getOrNull(index)
                when {
                    name != null -> {
                        Text(
                            name,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            style =
                                drawnText(
                                    if (next) 1.0625 else 1.0,
                                    if (next) FontWeight.SemiBold else FontWeight.Medium,
                                    line = if (next) 1.38 else 1.3,
                                ).balanced(),
                        )
                    }

                    next -> {
                        TextLine(share, alpha = 0.6f)
                    }

                    else -> {
                        TextLine(share)
                    }
                }
            }
        }
    }
}

@Composable
private fun ReturnsCard() {
    Column(Modifier.padding(1.0.em), verticalArrangement = Arrangement.spacedBy(0.55.em)) {
        Row(
            Modifier.padding(bottom = 0.15.em),
            horizontalArrangement = Arrangement.spacedBy(0.5.em),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val quiet = MaterialTheme.colorScheme.onSurfaceVariant
            CardIcon(R.drawable.ic_calendar_clock, 1.15, quiet)
            Text(
                stringResource(R.string.how_it_works_days_later),
                color = quiet,
                style = drawnText(1.0, FontWeight.Medium, line = 1.4),
            )
        }
        ANSWERS.forEachIndexed { index, share ->
            AnswerRow(share, if (index == RIGHT) AnswerMark(MaterialTheme.colorScheme.tertiary, R.drawable.ic_check) else null)
        }
    }
}

internal class AnswerMark(
    val color: Color,
    @param:DrawableRes val icon: Int,
)

@Composable
internal fun AnswerRow(
    share: Float,
    mark: AnswerMark?,
    height: Double = 2.5,
) {
    val shape = RoundedCornerShape(0.65.em)
    val look =
        if (mark == null) {
            Modifier.border(0.0625.em, MaterialTheme.colorScheme.outlineVariant, shape)
        } else {
            Modifier.background(mark.color.copy(alpha = 0.1f), shape).border(0.1.em, mark.color, shape)
        }
    Row(
        Modifier
            .fillMaxWidth()
            .height(height.em)
            .then(look)
            .padding(horizontal = 0.9.em),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.weight(1f)) { if (mark == null) TextLine(share) else TextLine(share, alpha = 0.55f, color = mark.color) }
        mark?.let { CardIcon(it.icon, 1.2, it.color) }
    }
}

@Composable
private fun ColumnScope.RoadCard(buddy: BuddyLook) {
    val colors = MaterialTheme.colorScheme
    Row(
        Modifier
            .align(Alignment.CenterHorizontally)
            .fillMaxWidth()
            .padding(start = 1.5.em, top = 9.4.em, end = 1.5.em, bottom = 2.4.em)
            .drawBehind {
                val line = 0.14.em.toPx()
                drawRect(colors.outlineVariant, Offset(0f, center.y - line / 2), Size(size.width, line))
            },
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(1.9.em).background(colors.tertiary, CircleShape), contentAlignment = Alignment.Center) {
            CardIcon(R.drawable.ic_check, 1.15, colors.surface)
        }
        Box(
            Modifier
                .size(3.3.em)
                .drawBehind { drawCircle(colors.tertiary.copy(alpha = 0.18f), size.minDimension / 2 + 0.4.em.toPx()) }
                .background(colors.surfaceContainerLow, CircleShape)
                .border(0.2.em, colors.tertiary, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Text("$HERE", color = colors.onTertiaryContainer, style = drawnText(1.2, FontWeight.SemiBold, line = 1.2))
            // Standing on the place, past the row that holds it.
            StageBuddy(
                buddy,
                8.0,
                BuddyExpression.Happy,
                Modifier.offset(y = (-3.4).em).wrapContentSize(Alignment.BottomCenter, unbounded = true),
            )
        }
        repeat(AHEAD) {
            val place = Modifier.size(1.9.em).background(colors.surfaceContainerLow, CircleShape)
            Box(place.border(0.1.em, colors.outlineVariant, CircleShape))
        }
        Box(Modifier.background(colors.surfaceContainerLow).padding(start = 0.3.em)) { CardIcon(R.drawable.ic_flag, 1.5, colors.onSurface) }
    }
}

@Composable
private fun TalkCard() {
    val colors = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth().padding(1.1.em), verticalArrangement = Arrangement.spacedBy(0.7.em)) {
        TURNS.forEachIndexed { index, bars ->
            val learner = index == LEARNER_TURN
            val round = 1.1.em
            val tail = 0.3.em
            Row(
                Modifier
                    .align(if (learner) Alignment.End else Alignment.Start)
                    .height(3.2.em)
                    .background(
                        if (learner) colors.onSurface else colors.surfaceContainerHigh,
                        if (learner) RoundedCornerShape(round, round, tail, round) else RoundedCornerShape(round, round, round, tail),
                    ).padding(horizontal = 1.1.em),
                horizontalArrangement = Arrangement.spacedBy(0.2.em),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                bars.forEach {
                    Box(
                        Modifier
                            .width(0.2.em)
                            .height((it / 12.0).em)
                            .background(if (learner) colors.surface else colors.onSurfaceVariant, CircleShape),
                    )
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.PilesCard() {
    val travel by rememberArrival(TRAVEL_MILLIS, ZoonkMotion.EaseSwing, delayMillis = TRAVEL_DELAY_MILLIS)
    val ink = MaterialTheme.colorScheme.onSurface
    val page = MaterialTheme.colorScheme.surfaceContainerLow
    val accent = MaterialTheme.zoonk.vizAccent
    val highlight = MaterialTheme.zoonk.vizHighlight

    Canvas(
        Modifier
            .align(Alignment.CenterHorizontally)
            .padding(horizontal = 1.1.em)
            .widthIn(max = 18.5.em)
            .fillMaxWidth()
            .aspectRatio(PILES_WIDTH / PILES_HEIGHT),
    ) {
        scale(size.width / PILES_WIDTH, pivot = Offset.Zero) {
            val first = PILE_X.first()
            val from = Offset(PILE_X.last() - first, -EXTRA * STEP) * (1 - travel)
            PILE_X.forEachIndexed { pile, x ->
                repeat(if (pile == 0) EVEN - EXTRA else EVEN) { row -> block(x, rowTop(row), ink.copy(alpha = 0.18f)) }
            }
            repeat(EXTRA) { block(first + from.x, rowTop(EVEN - EXTRA + it) + from.y, accent) }

            withTransform({
                translate(from.x + first + BLOCK_WIDTH - 14, from.y + rowTop(EVEN - 1) + 6)
                scale(1.35f, pivot = Offset.Zero)
            }) {
                drawPath(HandGlyph, page)
                drawPath(HandGlyph, ink, style = Stroke(1.6f, cap = StrokeCap.Round, join = StrokeJoin.Round))
            }

            val even = rowTop(EVEN - 1) - BLOCK_GAP
            val dashes = PathEffect.dashPathEffect(floatArrayOf(5f, 5f))
            drawLine(highlight, Offset(10f, even), Offset(230f, even), 2f, StrokeCap.Round, dashes)
            drawLine(ink.copy(alpha = 0.25f), Offset(10f, PILES_FLOOR + 1), Offset(230f, PILES_FLOOR + 1), 2f, StrokeCap.Round)
        }
    }
}

private fun DrawScope.block(
    x: Float,
    y: Float,
    color: Color,
) = drawRoundRect(color, Offset(x, y), Size(BLOCK_WIDTH, BLOCK_HEIGHT), CornerRadius(3f))

private fun rowTop(row: Int) = PILES_FLOOR - (row + 1) * STEP

@Composable
private fun WordReturnsCard() {
    Column(
        Modifier.fillMaxWidth().padding(1.1.em),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(1.2.em),
    ) {
        WordPill(FIRST_WORDS.first(), Modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape))
        WordReturns()
    }
}

@Composable
private fun WordReturns() {
    val measurer = rememberTextMeasurer()
    val unit = stringResource(R.string.how_it_works_days_unit)
    val ink = MaterialTheme.colorScheme.onSurface
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val success = MaterialTheme.colorScheme.tertiary
    val number = drawnText(weight = FontWeight.SemiBold)
    val small = drawnText(weight = FontWeight.Medium)

    Canvas(Modifier.fillMaxWidth().aspectRatio(RETURNS_WIDTH / RETURNS_HEIGHT)) {
        val unitPx = size.width / RETURNS_WIDTH
        val floor = RETURNS_FLOOR * unitPx
        drawLine(ink.copy(alpha = 0.15f), Offset(0f, floor), Offset(size.width, floor), 1.5f * unitPx)
        LANDINGS.forEachIndexed { index, (x, _) ->
            val from = if (index == 0) RETURNS_START else LANDINGS[index - 1].first
            val hop =
                Path().apply {
                    moveTo(from * unitPx, floor)
                    quadraticTo((from + x) / 2 * unitPx, floor - (14 + (x - from) * 0.62f) * unitPx, x * unitPx, floor)
                }
            val dots = PathEffect.dashPathEffect(floatArrayOf(0.5f * unitPx, 4.5f * unitPx))
            drawPath(hop, ink.copy(alpha = 0.35f), style = Stroke(2.25f * unitPx, cap = StrokeCap.Round, pathEffect = dots))
        }
        LANDINGS.forEach { (x, days) ->
            drawCircle(success, 6 * unitPx, Offset(x * unitPx, floor))
            val style = number.copy(color = ink, fontSize = (13 * unitPx / density).sp)
            label(measurer, "$days", style, Offset(x * unitPx, floor + 24 * unitPx))
        }
        val last = LANDINGS.last().first * unitPx
        label(measurer, unit, small.copy(color = quiet, fontSize = (11 * unitPx / density).sp), Offset(last, floor + 39 * unitPx))
    }
}

/** [text] centered on [baseline], kept inside the drawing where a language's word is long. */
private fun DrawScope.label(
    measurer: TextMeasurer,
    text: String,
    style: TextStyle,
    baseline: Offset,
) {
    val measured = measurer.measure(text, style, maxLines = 1)
    val start = (baseline.x - measured.size.width / 2f).coerceAtMost(size.width - measured.size.width)
    drawText(measured, topLeft = Offset(start, baseline.y - measured.firstBaseline))
}

@Composable
private fun CardIcon(
    @DrawableRes icon: Int,
    size: Double,
    tint: Color,
) = Icon(painterResource(icon), contentDescription = null, Modifier.size(size.em), tint = tint)

/** By then each subject is at its row, so the list comes in over the same names in the same places. */
private const val SORT_MILLIS = 200

private val LESSON_LINES = listOf(0.72f, 0.64f, 0.52f, 0.7f)

private val SITUATIONS =
    listOf(
        R.string.how_it_works_situation_meet,
        R.string.how_it_works_situation_cafe,
        R.string.how_it_works_situation_directions,
        R.string.how_it_works_situation_shop,
    )

private const val HERE = 2
private const val AHEAD = 2

private val TURNS =
    listOf(
        listOf(5, 9, 14, 8, 12, 6, 10, 15, 9, 5, 8, 4),
        listOf(4, 10, 16, 11, 7, 13, 17, 9, 12, 6),
        listOf(6, 12, 8, 15, 10, 5, 9),
    )
private const val LEARNER_TURN = 1

private const val PILES_WIDTH = 240f
private const val PILES_HEIGHT = 156f
private const val PILES_FLOOR = 138f
private const val BLOCK_WIDTH = 46f
private const val BLOCK_HEIGHT = 11f
private const val BLOCK_GAP = 4f
private const val STEP = BLOCK_HEIGHT + BLOCK_GAP
private val PILE_X = listOf(24f, 97f, 170f)

private const val EVEN = 6
private const val EXTRA = 2

/** Main's `animate-travel`. */
private const val TRAVEL_MILLIS = 417
private const val TRAVEL_DELAY_MILLIS = 208

private val HandGlyph =
    PathParser()
        .parsePathString(
            "M8 13V4.5a1.7 1.7 0 0 1 3.4 0V11l5.4 1.1a2.6 2.6 0 0 1 2.1 2.9l-.7 4.6a3 3 0 0 1-3 2.6H11a4 4 0 0 1-3.2-1.6l-3.6-4.9a1.7 1.7 0 0 1 2.6-2.2z",
        ).toPath()

private const val RETURNS_WIDTH = 252f
private const val RETURNS_HEIGHT = 93f
private const val RETURNS_FLOOR = 52f
private const val RETURNS_START = 4f

/** Where each return lands, and after how many days: core's first `WORD_INTERVAL_DAYS`. */
private val LANDINGS = listOf(24f to 1, 58f to 3, 100f to 7, 156f to 14, 232f to 30)
