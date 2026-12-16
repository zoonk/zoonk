package com.zoonk.android.feature.practice

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.passageBeside
import com.zoonk.android.ui.scaffold.spreadShows

@Composable
internal fun RunSegments(
    questions: List<Question>,
    run: QuestionRun,
) {
    if (questions.isEmpty()) return
    RunMeter(index = run.index, total = questions.size, segments(questions, run))
}

@Composable
internal fun RunMeter(
    index: Int,
    total: Int,
    segments: List<TaskSegment>,
    done: Int = index,
) {
    val current = minOf(index + 1, total)
    val label = stringResource(R.string.practice_progress, current, total)
    RunHeader {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (total > 40) {
                Meter(done.toFloat() / total, Modifier.weight(1f), height = 4.dp, contentDescription = label)
            } else {
                TaskSegments(segments, Modifier.weight(1f), contentDescription = label, done = done)
            }
            Text(
                "$current / $total",
                modifier = Modifier.clearAndSetSemantics {},
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** A run's progress over its question, on the question's edges. */
@Composable
internal fun RunHeader(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val alignment = if (spreadShows()) Alignment.CenterEnd else Alignment.Center
    Box(Modifier.fillMaxWidth(), contentAlignment = alignment) {
        val column = if (passageBeside()) Modifier.fillMaxWidth().padding(horizontal = pageMargin()) else Modifier.taskColumn()
        Box(column.padding(bottom = 8.dp).then(modifier)) { content() }
    }
}
