package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.layoutHolds
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatTotalDuration
import com.zoonk.api.models.PlanLinkOutline
import com.zoonk.api.models.PlanLinkStage
import com.zoonk.api.models.PlanLinkTopic

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SharedPlanReadout(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    if (outline.lessons == 0L) return

    val lessons = outline.lessons.toInt()

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Readout(
                pluralStringResource(R.plurals.plan_lesson_count, lessons, lessons),
                Modifier.alignByBaseline(),
                style = MaterialTheme.typography.displayMedium,
            )
            Readout(
                formatTotalDuration(outline.estimatedMinutes, currentLocale()),
                Modifier.alignByBaseline(),
                style = MaterialTheme.typography.headlineMedium,
            )
        }
    }
}

/**
 * Main's `SharedPlanPath`: a shared plan as the numbered stages a new plan starts with, the first open on its topics, as the
 * Plan shows them every day. Nobody has walked it yet.
 */
@Composable
fun SharedPlanPath(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    val numbered = outline.stages.mapIndexed { index, stage -> (index + 1L) to stage }

    Column(modifier.dividedRows()) {
        listPathStageRows(numbered) { false }.forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            when (row) {
                is PathStageRow.Stage -> {
                    SharedStageItem(row.stage.first, row.stage.second)
                }

                is PathStageRow.Far -> {
                    PathStagesFold(
                        pluralStringResource(R.plurals.plan_more_stages, row.stages.size, row.stages.size),
                        done = false,
                        markColumn = false,
                    ) {
                        row.stages.forEachIndexed { farIndex, (number, stage) ->
                            if (farIndex > 0) ListDivider()
                            SharedStageItem(number, stage)
                        }
                    }
                }

                // Nobody has walked a shared plan, so none of its stages is finished.
                is PathStageRow.Finished -> {}
            }
        }
    }
}

@Composable
private fun SharedStageItem(
    number: Long,
    stage: PlanLinkStage,
) {
    var open by rememberSaveable(number) { mutableStateOf(number == 1L) }
    Column(Modifier.layoutHolds()) {
        PathStageRowContent(
            number,
            state = null,
            value = lessonCount(stage.lessons.toInt()),
            onClick = { open = !open },
            expanded = open,
        )
        if (open) {
            ListDivider()
            Column(Modifier.dividedRows()) {
                stage.topics.forEachIndexed { index, topic ->
                    if (index > 0) ListDivider(Modifier.padding(start = nestedRowsIndent()))
                    SharedTopicRow(topic)
                }
            }
        }
    }
}

@Composable
private fun SharedTopicRow(topic: PlanLinkTopic) {
    ListRow(
        headline = { Text(topic.name, fontWeight = FontWeight.Normal) },
        indent = nestedRowsIndent(),
        leading = { StatusMark(MarkStatus.Todo) },
        meta = { Text(lessonCount(topic.lessons.toInt())) },
    )
}
