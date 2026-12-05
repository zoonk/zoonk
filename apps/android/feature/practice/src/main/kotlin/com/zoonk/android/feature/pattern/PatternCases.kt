package com.zoonk.android.feature.pattern

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MistakePatternExamplesInner

/** Where the learner slipped, with the changed words marked: the first case with its fix, the others as said. */
@Composable
internal fun PatternCases(examples: List<MistakePatternExamplesInner>) {
    val first = examples.firstOrNull() ?: return
    val (answer, correct) = changedWords(first.answer, first.correctAnswer)

    Column {
        Column(Modifier.padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            CaseLine(answer, right = false)
            CaseLine(correct, right = true)
        }
        examples.drop(1).forEach { example ->
            HorizontalDivider()
            CaseLine(changedWords(example.answer, example.correctAnswer).first, right = false, Modifier.padding(vertical = 16.dp))
        }
    }
}

@Composable
private fun CaseLine(
    parts: ChangedWords,
    right: Boolean,
    modifier: Modifier = Modifier,
) {
    val style = MaterialTheme.zoonkType.lessonText
    val mark = if (right) MaterialTheme.colorScheme.tertiary else MaterialTheme.zoonk.destructive
    val text = if (right) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.error
    val words = parts.changed.trimEnd()
    val line =
        buildAnnotatedString {
            append(parts.before)
            withStyle(
                SpanStyle(
                    color = text,
                    background = mark.copy(alpha = CHANGED_TINT),
                    textDecoration = if (right) null else TextDecoration.LineThrough,
                ),
            ) { append(words) }
            append(parts.changed.substring(words.length))
            append(parts.after)
        }

    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(
            painterResource(if (right) R.drawable.ic_check else R.drawable.ic_close),
            contentDescription = stringResource(if (right) R.string.pattern_correct_version else R.string.pattern_you_said),
            modifier = Modifier.padding(top = MARK_TOP).size(MARK),
            tint = mark,
        )
        Text(line, style = style)
    }
}

private const val CHANGED_TINT = 0.12f
private val MARK = 16.dp
private val MARK_TOP = 6.dp
