package com.zoonk.android.feature.howitworks

import androidx.annotation.StringRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

/*
 * What a learner knows from elsewhere, drawn from real things in the app's own material: loose cards and pills on the
 * stage, and a dark video player.
 */

/** Our card lies over its middle, so it has no play button, which would show as half a white circle. */
@Composable
internal fun VideoPlayer() {
    val shape = RoundedCornerShape(1.1.em)
    Box(
        Modifier
            .width(18.5.em)
            .aspectRatio(PLAYER_WIDTH / PLAYER_HEIGHT)
            .dropShadow(shape, Shadow(1.75.em, PlayerShadow, offset = DpOffset(0.dp, 0.5.em)))
            .clip(shape)
            .background(PlayerGround),
    ) {
        Canvas(Modifier.matchParentSize()) {
            scale(size.width / PLAYER_WIDTH, pivot = Offset.Zero) {
                val slide = Color.White.copy(alpha = 0.16f)
                drawRect(Color.White.copy(alpha = 0.07f), size = Size(PLAYER_WIDTH, PLAYER_HEIGHT))
                drawRoundRect(slide, Offset(28f, 24f), Size(86f, 7f), CornerRadius(3.5f))
                SLIDE_PILES.forEach { (x, rows) ->
                    repeat(rows) { drawRoundRect(slide, Offset(x, 122f - (it + 1) * 12f), Size(36f, 8f), CornerRadius(2.5f)) }
                }
                val teacher = Color.White.copy(alpha = 0.3f)
                drawRoundRect(Color.White.copy(alpha = 0.1f), Offset(222f, 18f), Size(56f, 56f), CornerRadius(10f))
                drawCircle(teacher, 9f, Offset(250f, 39f))
                drawPath(Shoulders, teacher)
            }
        }
        Row(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(start = 1.2.em, end = 1.2.em, bottom = 0.95.em),
            horizontalArrangement = Arrangement.spacedBy(0.8.em),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .weight(1f)
                    .height(0.25.em)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.3f)),
            ) {
                Box(Modifier.fillMaxWidth(WATCHED).fillMaxHeight().background(Color.White, CircleShape))
            }
            Text(VIDEO_LENGTH, color = Color.White, style = drawnText(0.85, FontWeight.Medium, line = 0.85).withTabularFigures())
        }
    }
}

internal val ANSWERS = listOf(0.58f, 0.44f, 0.66f)
internal const val RIGHT = 1
private const val MISSED = 0

@Composable
internal fun MissedQuestion() {
    val wrong = MaterialTheme.zoonk.destructive
    Box(Modifier.width(17.5.em), contentAlignment = Alignment.BottomCenter) {
        Box(
            Modifier
                .width(13.5.em)
                .height(5.0.em)
                .faded(0.5f)
                .looseCard(),
        )
        Box(
            Modifier
                .padding(bottom = 0.8.em)
                .width(15.5.em)
                .height(5.0.em)
                .faded(0.75f)
                .looseCard(),
        )
        Column(
            Modifier
                .padding(bottom = 1.6.em)
                .fillMaxWidth()
                .looseCard()
                .padding(1.05.em),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(0.5.em)) {
                TextLine(0.94f, alpha = 0.55f)
                TextLine(0.62f, alpha = 0.55f)
            }
            Column(Modifier.padding(top = 0.95.em), verticalArrangement = Arrangement.spacedBy(0.55.em)) {
                ANSWERS.forEachIndexed { index, share ->
                    AnswerRow(share, if (index == MISSED) AnswerMark(wrong, R.drawable.ic_close) else null, 2.4)
                }
            }
        }
    }
}

/** The learner's buddy in main's box for it, [width] em wide: a small one stands in it at its own size. */
@Composable
internal fun StageBuddy(
    buddy: BuddyLook,
    width: Double,
    expression: BuddyExpression,
    modifier: Modifier = Modifier,
) {
    Box(modifier.size(width.em, buddyHeight(width).em), contentAlignment = Alignment.BottomCenter) {
        StandingBuddy(
            buddy,
            buddyHeight(width).em,
            Modifier.padding(bottom = (width * BUDDY_FOOT).em).wrapContentSize(Alignment.BottomCenter, unbounded = true),
            expression = expression,
        )
    }
}

internal fun buddyHeight(width: Double) = width * BUDDY_BOX

@Composable
internal fun WordCards() {
    Column(verticalArrangement = Arrangement.spacedBy(0.9.em)) {
        FIRST_WORDS.withIndex().chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(0.9.em)) {
                pair.forEach { (index, word) ->
                    Box(
                        Modifier.rotate(CARD_TILTS[index]).size(8.4.em, 5.0.em).looseCard(RoundedCornerShape(1.0.em)),
                        contentAlignment = Alignment.Center,
                    ) { Word(word, 1.35) }
                }
            }
        }
    }
}

@Composable
internal fun FadingWords() {
    val gone = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.12f)
    FlowRow(
        Modifier.width(19.0.em),
        horizontalArrangement = Arrangement.spacedBy(0.75.em, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(0.75.em),
    ) {
        FIRST_WORDS.forEachIndexed { index, word ->
            WordPill(word, Modifier.faded(WORDS_LEFT[index]).looseCard(CircleShape))
        }
        repeat(WORDS_GONE) { Box(Modifier.size(4.0.em, 3.2.em).dashedBorder(0.12.em, gone, CircleShape)) }
    }
}

@Composable
internal fun WordPill(
    @StringRes word: Int,
    modifier: Modifier,
) {
    Box(modifier.height(3.2.em).padding(horizontal = 1.4.em), contentAlignment = Alignment.Center) { Word(word, 1.3) }
}

@Composable
private fun Word(
    @StringRes word: Int,
    size: Double,
) = Text(stringResource(word), maxLines = 1, style = drawnText(size, FontWeight.SemiBold, tracking = -0.025))

@Composable
internal fun DayWall() {
    Column(Modifier.width(18.0.em).looseCard().padding(1.3.em)) {
        Row(horizontalArrangement = Arrangement.spacedBy(0.4.em)) {
            Text(
                "$DAYS_IN_A_ROW",
                Modifier.alignByBaseline(),
                style = drawnText(3.4, FontWeight.Bold, line = 3.4, tracking = -0.05).withTabularFigures(),
            )
            Text(
                stringResource(R.string.how_it_works_days_in_a_row),
                Modifier.alignByBaseline(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = drawnText(1.1, FontWeight.Medium, line = 1.1),
            )
        }
        val day = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.15f)
        Column(Modifier.padding(top = 1.2.em), verticalArrangement = Arrangement.spacedBy(0.4.em)) {
            repeat(DAY_ROWS) {
                Row(horizontalArrangement = Arrangement.spacedBy(0.4.em)) {
                    repeat(DAY_COLUMNS) { Box(Modifier.weight(1f).aspectRatio(1f).background(day, RoundedCornerShape(0.4.em))) }
                }
            }
        }
    }
}

@Composable
internal fun BrowserTabs() {
    val colors = MaterialTheme.zoonk
    val blue = MaterialTheme.colorScheme.tertiary
    val marks =
        with(colors) {
            listOf(
                vizAccent,
                vizSecondary,
                destructive,
                blue,
                vizSeries5,
                vizSecondary,
                vizAccent,
                blue,
                destructive,
                vizAccent,
            )
        }
    Column(Modifier.width(19.0.em).looseCard().clip(RoundedCornerShape(1.1.em))) {
        Row(
            Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.15f))
                .padding(start = 0.7.em, top = 0.6.em, end = 0.7.em),
            horizontalArrangement = Arrangement.spacedBy(0.15.em),
        ) {
            marks.forEachIndexed { index, mark ->
                val site = @Composable { Box(Modifier.size(0.75.em).background(mark, RoundedCornerShape(0.22.em))) }
                if (index == 0) {
                    Row(
                        Modifier
                            .weight(2.2f)
                            .height(2.1.em)
                            .background(
                                MaterialTheme.colorScheme.surfaceContainerLow,
                                RoundedCornerShape(topStart = 0.5.em, topEnd = 0.5.em),
                            ).padding(horizontal = 0.6.em),
                        horizontalArrangement = Arrangement.spacedBy(0.4.em),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        site()
                        TextLine(1f)
                    }
                } else {
                    Box(Modifier.weight(1f).height(2.1.em), contentAlignment = Alignment.Center) { site() }
                }
            }
        }
        Column(Modifier.padding(1.0.em), verticalArrangement = Arrangement.spacedBy(1.1.em)) {
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(1.9.em)
                    .background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape)
                    .padding(horizontal = 0.9.em),
                contentAlignment = Alignment.CenterStart,
            ) { TextLine(0.46f, height = 0.4.em) }
            Row(horizontalArrangement = Arrangement.spacedBy(1.0.em)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(0.65.em)) {
                    TextLine(0.82f, alpha = 0.6f, height = 0.75.em)
                    listOf(1f, 0.94f, 0.98f, 0.6f).forEach { TextLine(it) }
                }
                Box(Modifier.size(5.6.em).background(blue.copy(alpha = 0.15f), RoundedCornerShape(0.7.em)))
            }
        }
    }
}

private const val PLAYER_WIDTH = 296f
private const val PLAYER_HEIGHT = 185f
private val SLIDE_PILES = listOf(62f to 6, 112f to 4, 162f to 5)
private val PlayerGround = Color(0xFF171717)
private val PlayerShadow = Color(0x33000000)
private val Shoulders = PathParser().parsePathString("M232 74c0-11 8-17 18-17s18 6 18 17z").toPath()
private const val WATCHED = 0.04f
private const val VIDEO_LENGTH = "52:10"

/** Main's box for a buddy, as tall as it is wide times this, and the room under its feet. */
private const val BUDDY_BOX = 140.0 / 120
private const val BUDDY_FOOT = 2.0 / 120

internal val FIRST_WORDS =
    listOf(
        R.string.how_it_works_word_apple,
        R.string.how_it_works_word_boy,
        R.string.how_it_works_word_cat,
        R.string.how_it_works_word_milk,
        R.string.how_it_works_word_bread,
        R.string.how_it_works_word_girl,
    )
private val CARD_TILTS = listOf(-4f, 3f, 2f, -3f, -2f, 5f)

private val WORDS_LEFT = listOf(1f, 0.78f, 0.56f, 0.38f, 0.22f, 0.12f)
private const val WORDS_GONE = 4

private const val DAYS_IN_A_ROW = 300
private const val DAY_COLUMNS = 8
private const val DAY_ROWS = 6
