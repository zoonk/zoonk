package com.zoonk.android.feature.activities

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.PlayableLibraryStepActivityContentGuessRevealFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentGuessRevealFieldsTruthComputedWorkingsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentGuessRevealValue as GuessRevealContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentGuessRevealFieldsTruth.PlayableLibraryStepActivityContentGuessRevealFieldsTruthCitedValue as CitedTruth
import com.zoonk.api.models.PlayableLibraryStepActivityContentGuessRevealFieldsTruth.PlayableLibraryStepActivityContentGuessRevealFieldsTruthComputedValue as ComputedTruth

val guessRevealRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_badge_estimate_first, R.drawable.ic_target) },
        canvas = { GuessRevealActivity(it) },
        numericQuestionAsTitle = { (it as GuessRevealContent).value.practice == null },
        showsData = { (it as GuessRevealContent).value.fields.truth is CitedTruth },
        explain = ActivityExplain { GuessRevealExplain(it) },
    )

@Composable
private fun GuessRevealActivity(props: ActivityProps) {
    val fields = (props.content as GuessRevealContent).value.fields

    ActivityGuessReveal(
        scale = GuessScale(fields.min, fields.max, log = fields.scale == PlayableLibraryStepActivityContentGuessRevealFields.Scale.LOG),
        unit = fields.unit,
        guess = props.answer.numericValue,
        actual = props.expected.numericValue,
        props = props,
        onGuessChange = { props.onAnswerChange(numericAnswer(it)) },
    )
}

/** How far the guess was, how the real value is worked out, and what to take from it. */
@Composable
private fun GuessRevealExplain(checked: ActivityChecked) {
    val fields = (checked.content as GuessRevealContent).value.fields
    val actual = checked.expected.numericValue
    val guess = checked.answer.numericValue

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (actual != null && guess != null) ActivityGuessComparison(actual, guess, checked.isCorrect, fields.unit)
        (fields.truth as? ComputedTruth)?.let { GuessWorkings(it.value.workings) }
        fields.comparison?.let { RichText(it, style = MaterialTheme.typography.bodyMedium) }
        ActivityTakeaway(fields.takeaway)
    }
}

@Composable
private fun GuessWorkings(workings: List<PlayableLibraryStepActivityContentGuessRevealFieldsTruthComputedWorkingsInner>) {
    val locale = currentLocale()

    Surface(
        shape = RoundedCornerShape(ZoonkRadius.xl),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val style = MaterialTheme.typography.bodyMedium.withTabularFigures()
            workings.forEach { working ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        ActivityExpression.evaluate(working.expression)?.let { formatAmount(it, locale) }.orEmpty(),
                        style = style.copy(fontWeight = FontWeight.Medium),
                    )
                    Text(working.label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = style)
                }
            }
        }
    }
}
