package com.zoonk.android.feature.howitworks

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import com.zoonk.android.R
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

/** A question about what the learner just got wrong, and their [buddy] answering it. */
@Composable
internal fun AskCard(buddy: BuddyLook) {
    Column(Modifier.fillMaxWidth().padding(1.0.em), verticalArrangement = Arrangement.spacedBy(0.9.em)) {
        Text(
            stringResource(R.string.how_it_works_ask_question),
            Modifier
                .align(Alignment.End)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(1.1.em))
                .padding(horizontal = 1.0.em, vertical = 0.65.em),
            style = drawnText(weight = FontWeight.Medium, line = 1.38),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(0.75.em)) {
            Buddy(buddy, Modifier.size(3.0.em), BuddyExpression.Happy, crop = BuddyCrop.Face)
            Column(Modifier.weight(1f).padding(top = 0.75.em), verticalArrangement = Arrangement.spacedBy(0.65.em)) {
                ANSWER_LINES.forEach { TextLine(it) }
            }
        }
    }
}

/** A chapter's lessons done by its test, and the one the plan goes on from. */
@Composable
internal fun TestedOutCard() {
    val passed = MaterialTheme.colorScheme.onTertiaryContainer
    Column(Modifier.padding(top = 0.9.em)) {
        Row(
            Modifier.padding(start = 1.4.em),
            horizontalArrangement = Arrangement.spacedBy(0.5.em),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CardIcon(R.drawable.ic_verified, 1.35, passed)
            Text(
                stringResource(R.string.how_it_works_test_passed),
                color = passed,
                style = drawnText(weight = FontWeight.SemiBold, line = 1.38),
            )
        }
        LessonsCard(here = KNOWN_LESSONS)
    }
}

/** A mock exam in progress: its clock, how far in it is and a question with an answer picked, unmarked. */
@Composable
internal fun MockCard() {
    val colors = MaterialTheme.colorScheme
    val ink = colors.onSurface
    Column(Modifier.padding(1.25.em), verticalArrangement = Arrangement.spacedBy(1.0.em)) {
        Row(horizontalArrangement = Arrangement.spacedBy(1.0.em), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).height(0.375.em).background(ink.copy(alpha = 0.15f), CircleShape)) {
                Box(Modifier.fillMaxWidth(ANSWERED).fillMaxHeight().background(ink, CircleShape))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(0.375.em), verticalAlignment = Alignment.CenterVertically) {
                CardIcon(R.drawable.ic_timer, 1.35, ink)
                Text(TIME_LEFT, style = drawnText(weight = FontWeight.SemiBold).withTabularFigures())
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(0.5.em)) {
            TextLine(0.96f, alpha = 0.6f)
            TextLine(0.7f, alpha = 0.6f)
        }
        Column(verticalArrangement = Arrangement.spacedBy(0.5.em)) {
            ANSWERS.forEachIndexed { index, share ->
                val picked = index == PICKED
                val shape = RoundedCornerShape(0.6.em)
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(2.5.em)
                        .background(if (picked) colors.surfaceContainerHigh else Color.Transparent, shape)
                        .border(if (picked) 0.125.em else 0.0625.em, if (picked) ink else colors.outlineVariant, shape)
                        .padding(horizontal = 0.875.em),
                    contentAlignment = Alignment.CenterStart,
                ) { TextLine(share, alpha = if (picked) 0.6f else 0.15f) }
            }
        }
    }
}

/** A chapter on one page: its subject in the middle and a branch for each main idea. */
@Composable
internal fun MapCard() {
    val colors = MaterialTheme.colorScheme
    val viz = MaterialTheme.zoonk
    val card = colors.surfaceContainerLow
    val ink = colors.onSurface
    val branches =
        listOf(
            Branch(viz.vizAccent, side = -1, TOP),
            Branch(viz.vizSecondary, side = -1, BOTTOM),
            Branch(colors.tertiary, side = 1, TOP),
            Branch(viz.destructive, side = 1, BOTTOM),
        )

    Canvas(Modifier.padding(0.75.em).fillMaxWidth().aspectRatio(MAP_WIDTH / MAP_HEIGHT)) {
        scale(size.width / MAP_WIDTH, pivot = Offset.Zero) {
            branches.forEach { branch(it, leafColor = ink.copy(alpha = 0.15f), card) }
            pill(ink, Offset(104f, 73f), Size(92f, 38f))
            pill(card, Offset(123f, 88.5f), Size(54f, 7f))
        }
    }
}

private class BranchRow(
    val y: Float,
    val leaves: List<Float>,
)

private class Branch(
    val color: Color,
    val side: Int,
    val row: BranchRow,
)

private fun DrawScope.branch(
    branch: Branch,
    leafColor: Color,
    card: Color,
) {
    val side = branch.side
    val y = branch.row.y
    val node = MAP_CENTER.x + side * 72
    val leaf = MAP_CENTER.x + side * 112

    branch.row.leaves.forEach { leafY ->
        val twig =
            Path().apply {
                moveTo(node, y)
                quadraticTo(leaf - side * 6, y, leaf, leafY)
            }
        drawPath(twig, branch.color.copy(alpha = 0.5f), style = Stroke(2f, cap = StrokeCap.Round))
        pill(leafColor, Offset(if (side > 0) leaf else leaf - 32, leafY - 3.5f), Size(32f, 7f))
    }
    val bough =
        Path().apply {
            moveTo(MAP_CENTER.x, MAP_CENTER.y)
            cubicTo(MAP_CENTER.x + side * 20, y, MAP_CENTER.x + side * 30, y, node, y)
        }
    drawPath(bough, branch.color, style = Stroke(3f, cap = StrokeCap.Round))
    pill(branch.color, Offset(node - 27, y - 10), Size(54f, 20f))
    pill(card, Offset(node - 15, y - 2.5f), Size(30f, 5f))
}

private fun DrawScope.pill(
    color: Color,
    at: Offset,
    size: Size,
) = drawRoundRect(color, at, size, CornerRadius(size.height / 2))

/** The learner's [buddy] and the Trickster, face to face. */
@Composable
internal fun DuelCard(buddy: BuddyLook) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 1.0.em, vertical = 1.5.em),
        horizontalArrangement = Arrangement.spacedBy(1.0.em, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.Bottom,
    ) {
        StandingBuddy(buddy, 10.5.em, expression = BuddyExpression.Happy)
        Trickster(Modifier.size(11.0.em))
    }
}

/** A certificate with nobody's name on it yet. */
@Composable
internal fun CertificateCard() {
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier
            .padding(1.0.em)
            .fillMaxWidth()
            .border(0.125.em, colors.outlineVariant, RoundedCornerShape(0.75.em))
            .padding(horizontal = 1.5.em, vertical = 1.75.em),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(0.875.em),
    ) {
        CardIcon(R.drawable.ic_workspace_premium, 3.75, colors.tertiary)
        TextLine(0.62f, alpha = 0.6f, height = 0.75.em)
        TextLine(0.84f)
        TextLine(0.46f)
    }
}

/** Two ways to say one thing, both right. */
@Composable
internal fun OwnWordsCard() {
    val right = MaterialTheme.colorScheme.tertiary
    val shape = RoundedCornerShape(0.6.em)
    Column(Modifier.padding(1.25.em), verticalArrangement = Arrangement.spacedBy(0.75.em)) {
        Text(stringResource(R.string.how_it_works_coffee_ask), style = drawnText(weight = FontWeight.Medium, line = 1.38))
        listOf(R.string.how_it_works_coffee_like, R.string.how_it_works_coffee_can).forEach {
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(right.copy(alpha = 0.15f), shape)
                    .border(0.125.em, right, shape)
                    .padding(horizontal = 1.0.em, vertical = 0.875.em),
                horizontalArrangement = Arrangement.spacedBy(0.75.em),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(stringResource(it), Modifier.weight(1f), style = drawnText(weight = FontWeight.SemiBold, line = 1.38))
                CardIcon(R.drawable.ic_check, 1.3, right)
            }
        }
    }
}

private val ANSWER_LINES = listOf(0.92f, 1f, 0.64f)
private const val KNOWN_LESSONS = 3

private const val TIME_LEFT = "1:42:08"
private const val ANSWERED = 0.34f
private const val PICKED = 1

private const val MAP_WIDTH = 300f
private const val MAP_HEIGHT = 184f
private val MAP_CENTER = Offset(150f, 92f)
private val TOP = BranchRow(27f, listOf(14f, 40f))
private val BOTTOM = BranchRow(155f, listOf(142f, 168f))
