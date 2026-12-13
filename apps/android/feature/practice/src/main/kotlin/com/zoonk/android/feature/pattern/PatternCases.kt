package com.zoonk.android.feature.pattern

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MistakePatternExamplesInner

/** Where the learner slipped, with the changed words marked: the first case with its fix, the others as said. */
@Composable
internal fun PatternCases(examples: List<MistakePatternExamplesInner>) {
    val first = examples.firstOrNull() ?: return
    val (answer, correct) = changedWords(first.answer, first.correctAnswer)
    val style = MaterialTheme.zoonkType.lessonText
    val youSaid = stringResource(R.string.pattern_you_said)

    Column {
        Column(Modifier.padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ChangedLine(answer, right = false, youSaid, style)
            ChangedLine(correct, right = true, stringResource(R.string.pattern_correct_version), style)
        }
        examples.drop(1).forEach { example ->
            HorizontalDivider()
            ChangedLine(
                changedWords(example.answer, example.correctAnswer).first,
                right = false,
                youSaid,
                style,
                Modifier.padding(vertical = 16.dp),
            )
        }
    }
}
