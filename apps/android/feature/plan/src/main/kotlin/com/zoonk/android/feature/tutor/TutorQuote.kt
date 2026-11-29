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
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText

/**
 * Main's quote under the sheet's header: the question, the learner's answer to it, or the lesson
 * the conversation is about, in two lines at most behind a rule at its start.
 */
@Composable
internal fun TutorQuote(
    scope: TutorScope,
    quote: String,
    modifier: Modifier = Modifier,
) {
    val label = if (scope.aboutAnswer) R.string.tutor_quote_answer else R.string.tutor_quote
    val (before, after) = stringResource(label, QUOTE_MARK).split(QUOTE_MARK).let { it.first() to it.getOrElse(1) { "" } }
    val quoted = itemLine(quote)
    val line =
        buildAnnotatedString {
            append(before)
            append(quoted.text)
            append(after)
        }

    Row(modifier.height(IntrinsicSize.Min)) {
        Box(Modifier.width(QUOTE_RULE).fillMaxHeight().background(MaterialTheme.colorScheme.outline))
        RichTextLine(
            SpokenText(line, quoted.spoken?.let { before + it + after }),
            Modifier.padding(start = QUOTE_INSET),
            MaterialTheme.typography.bodySmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
            maxLines = 2,
        )
    }
}

private val TutorScope.aboutAnswer: Boolean
    get() = this is TutorScope.Answer || (this is TutorScope.Item && answered)

private const val QUOTE_MARK = ""
private val QUOTE_RULE = 2.dp
private val QUOTE_INSET = 10.dp
