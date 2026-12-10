package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.pattern.ChangedLine
import com.zoonk.android.feature.pattern.changedWords
import com.zoonk.android.feature.player.model.GrammarTipStep
import com.zoonk.android.ui.components.NumberedRows
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.SentencePart
import com.zoonk.android.ui.richtext.UnderlinedText
import com.zoonk.android.ui.theme.zoonkType

/** How big a grammar tip's steps draw: the lesson's explanation screen, or a row of a language unit's tips. */
enum class TipScale {
    Screen,
    Row,
}

/**
 * A grammar tip as the summary's numbered rows: each step's one point, then the sentence that shows it, its pattern
 * underlined, and its romanization and translation as muted lines. The step with a mistake shows the wrong sentence
 * struck where it differs, over the right one. Sentences are in [language].
 */
@Composable
fun GrammarTipSteps(
    language: String,
    steps: List<GrammarTipStep>,
    modifier: Modifier = Modifier,
    scale: TipScale = TipScale.Screen,
) {
    val styles = tipStyles(scale)
    val wrong = stringResource(R.string.player_language_tip_wrong)
    val correct = stringResource(R.string.player_language_tip_correct)

    val small = scale == TipScale.Row

    NumberedRows(steps.size, modifier, small) { index ->
        val step = steps[index]
        val sentence = step.parts.joinToString("") { it.text }

        RichInlineText(step.text, style = styles.line)
        // The romanization reads the sentence, so it sits tight under it; the translation keeps the row's gap.
        Column {
            val mistake = step.mistake
            if (mistake == null) {
                UnderlinedText(step.parts.map { SentencePart(it.text, it.mark == true) }, styles.sentence, language = language)
            } else {
                val (said, fixed) = changedWords(mistake, sentence)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    ChangedLine(said, right = false, wrong, styles.sentence, language = language, small = small)
                    ChangedLine(fixed, right = true, correct, styles.sentence, language = language, small = small)
                }
            }
            // A screen reader reads the sentence itself; its romanization would read the same words again.
            step.romanization?.let {
                Text(
                    it,
                    Modifier.clearAndSetSemantics {},
                    MaterialTheme.colorScheme.onSurfaceVariant,
                    style = styles.romanization,
                )
            }
        }
        step.translation?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = styles.muted) }
    }
}

private class TipStyles(
    val line: TextStyle,
    val sentence: TextStyle,
    val muted: TextStyle,
    val romanization: TextStyle,
)

@Composable
private fun tipStyles(scale: TipScale): TipStyles =
    when (scale) {
        TipScale.Screen -> {
            val line = MaterialTheme.zoonkType.lessonText
            TipStyles(
                line,
                line.copy(fontWeight = FontWeight.Medium),
                MaterialTheme.typography.bodyLarge,
                MaterialTheme.typography.bodyMedium,
            )
        }

        TipScale.Row -> {
            val line = MaterialTheme.typography.bodyMedium
            val muted = MaterialTheme.typography.bodySmall
            TipStyles(line, line.copy(fontWeight = FontWeight.Medium), muted, muted)
        }
    }
