package com.zoonk.android.feature.pattern

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MistakePatternExamplesInner

@Composable
internal fun PatternCases(examples: List<MistakePatternExamplesInner>) {
    if (examples.isEmpty()) return
    val style = MaterialTheme.zoonkType.lessonText
    val youSaid = stringResource(R.string.pattern_you_said)
    val correctVersion = stringResource(R.string.pattern_correct_version)

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        examples.forEachIndexed { index, example ->
            if (index > 0) HorizontalDivider()
            val (answer, correct) = changedWords(example.answer, example.correctAnswer)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ChangedLine(answer, right = false, youSaid, style)
                ChangedLine(correct, right = true, correctVersion, style)
            }
        }
    }
}
