package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.WORDS_MARK
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import kotlin.math.ceil

data class MomentScore(
    val answered: Int,
    val correct: Int,
    val spoken: Boolean = false,
)

/**
 * Main's `MomentReadouts`: how many were right and the Brain Power earned as large numbers among
 * small words, then the moment's [facts]. Shows nothing when there's nothing to tell.
 */
@Composable
fun MomentReadouts(
    brainPower: Long,
    modifier: Modifier = Modifier,
    score: MomentScore? = null,
    facts: List<String> = emptyList(),
) {
    val shownScore = score?.takeIf { it.answered > 0 }
    val earned = brainPower > 0

    if (shownScore == null && !earned && facts.isEmpty()) return

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (shownScore != null || earned) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(32.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                shownScore?.let { ScoreReadout(it) }
                if (earned) BrainPowerReadout(brainPower)
            }
        }
        if (facts.isNotEmpty()) {
            Text(facts.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
        }
    }
}

@Composable
private fun ScoreReadout(score: MomentScore) {
    val locale = currentLocale()
    val number = formatNumber(score.correct.toDouble(), locale)
    val sentence =
        pluralStringResource(
            if (score.spoken) R.plurals.moment_score_spoken else R.plurals.moment_score,
            score.correct,
            WORDS_MARK,
            formatNumber(score.answered.toDouble(), locale),
        )

    Readout(sentence, number, MaterialTheme.colorScheme.onSurface)
}

@Composable
private fun BrainPowerReadout(points: Long) {
    val locale = currentLocale()
    val shown = countedUp(points)
    val sentence = stringResource(R.string.moment_brain_power, WORDS_MARK).replace("+$WORDS_MARK", WORDS_MARK)

    Readout(sentence, "+" + formatNumber(shown.toDouble(), locale), MaterialTheme.zoonk.brainText)
}

/** Main's `BrainPowerCount`: the points alone, large, counting up where the moment celebrates, for a readout with its words under it. */
@Composable
fun BrainPowerCount(
    points: Long,
    style: TextStyle = stageFigure(),
) {
    Text(
        "+" + formatNumber(countedUp(points).toDouble(), currentLocale()),
        color = MaterialTheme.zoonk.brainText,
        style = style.withTabularFigures(),
    )
}

/** The sentence's words small and muted, its number large, wherever the language puts it. */
@Composable
private fun Readout(
    sentence: String,
    number: String,
    color: Color,
) {
    val words = MaterialTheme.typography.labelLarge
    val large = MaterialTheme.typography.displaySmall.withTabularFigures()
    val (before, after) = sentence.split(WORDS_MARK, limit = 2).let { it.first() to it.getOrElse(1) { "" } }

    Text(
        text =
            buildAnnotatedString {
                append(before)
                withStyle(
                    SpanStyle(
                        color = color,
                        fontSize = large.fontSize,
                        fontWeight = large.fontWeight,
                        fontFeatureSettings = large.fontFeatureSettings,
                    ),
                ) {
                    append(number)
                }
                append(after)
            },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = words.copy(lineHeight = large.lineHeight),
    )
}

/** Counts up once where the moment celebrates; never shows zero for points earned. */
@Composable
private fun countedUp(value: Long): Long {
    val plays = celebrates()
    val shown = remember { Animatable(if (plays) 0f else value.toFloat()) }

    LaunchedEffect(value, plays) {
        if (plays) {
            shown.animateTo(
                value.toFloat(),
                tween(ZoonkMotion.FILL_MILLIS, easing = ZoonkMotion.EaseOut),
            )
        } else {
            shown.snapTo(value.toFloat())
        }
    }

    return ceil(shown.value).toLong().coerceIn(1, value.coerceAtLeast(1))
}
