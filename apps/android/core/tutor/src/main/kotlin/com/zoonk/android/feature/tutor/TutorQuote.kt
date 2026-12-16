package com.zoonk.android.feature.tutor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText

data class TutorQuote(
    val question: String,
    val answer: String? = null,
    val written: Boolean = false,
)

@Composable
internal fun TutorQuoteLine(
    scope: TutorScope,
    quote: TutorQuote,
    modifier: Modifier = Modifier,
) {
    val question = itemLine(quote.question)
    val answer = quote.answer?.let { if (quote.written) SpokenText(AnnotatedString(it)) else itemLine(it) }
    val checked = (scope is TutorScope.Answer && scope.mistakeId != null) || (scope is TutorScope.Item && scope.answered)
    val label =
        when {
            answer != null && quote.written -> R.string.tutor_quote_wrote
            answer != null -> R.string.tutor_quote_picked
            checked -> R.string.tutor_quote_answer
            else -> R.string.tutor_quote
        }
    val template = if (answer == null) stringResource(label, QUESTION) else stringResource(label, ANSWER, QUESTION)
    val strong = SpanStyle(color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Medium)
    val line =
        buildAnnotatedString {
            for (char in template) {
                when (char) {
                    QUESTION -> append(question.text)
                    ANSWER -> answer?.let { withStyle(strong) { append(it.text) } }
                    else -> append(char)
                }
            }
        }
    val spoken =
        if (question.spoken != null || answer?.spoken != null) {
            val words = question.spoken ?: question.text.text
            if (answer == null) stringResource(label, words) else stringResource(label, answer.spoken ?: answer.text.text, words)
        } else {
            null
        }

    Row(modifier.height(IntrinsicSize.Min)) {
        Box(Modifier.width(QUOTE_RULE).fillMaxHeight().background(MaterialTheme.colorScheme.outline))
        RichTextLine(
            SpokenText(line, spoken),
            Modifier.padding(start = QUOTE_INSET),
            MaterialTheme.typography.bodySmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
        )
    }
}

private const val QUESTION = '\uE000'
private const val ANSWER = '\uE001'
private val QUOTE_RULE = 2.dp
private val QUOTE_INSET = 10.dp
