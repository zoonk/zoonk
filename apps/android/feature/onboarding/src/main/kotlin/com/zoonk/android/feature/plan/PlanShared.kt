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
import androidx.compose.ui.Alignment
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
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatTotalDuration
import com.zoonk.api.models.PlanLinkOutline
import com.zoonk.api.models.PlanLinkStage
import com.zoonk.api.models.PlanLinkTopic
import com.zoonk.api.models.PlanPathStage

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SharedPlanReadout(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    if (outline.estimatedMinutes == 0L) return

    val lessons = outline.lessons.toInt()
    val count = outline.topics.size

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Readout(pluralStringResource(R.plurals.plan_lesson_count, lessons, lessons), style = MaterialTheme.typography.displayMedium)
            val duration = outline.estimatedMinutes?.let { formatTotalDuration(it, currentLocale()) }
            Readout(
                duration ?: pluralStringResource(R.plurals.goalcontent_topic_count, count, count),
                style = MaterialTheme.typography.headlineMedium,
            )
        }
    }
}

/**
 * Main's `SharedPlanPath`: a shared plan as the numbered stages a new plan starts with, the first open on its topics, as the
 * Plan shows them every day. Nobody has walked it yet. A course that gives its own length shows no stage counts.
 */
@Composable
fun SharedPlanPath(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    val counts = outline.estimatedMinutes == null
    val numbered = outline.stages.mapIndexed { index, stage -> (index + 1L) to stage }

    Column(modifier) {
        listPathStageRows(numbered) { false }.forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            when (row) {
                is PathStageRow.Stage -> {
                    SharedStageItem(row.stage.first, row.stage.second, counts)
                }

                is PathStageRow.Far -> {
                    PathStagesFold(pluralStringResource(R.plurals.plan_more_stages, row.stages.size, row.stages.size), done = false) {
                        row.stages.forEachIndexed { farIndex, (number, stage) ->
                            if (farIndex > 0) ListDivider()
                            SharedStageItem(number, stage, counts)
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
    counts: Boolean,
) {
    var open by rememberSaveable(number) { mutableStateOf(number == 1L) }
    Column {
        PathStageRowContent(
            number,
            PlanPathStage.State.UPCOMING,
            value = if (counts) lessonCount(stage.lessons.toInt()) else null,
            onClick = { open = !open },
            expanded = open,
        )
        if (open) {
            ListDivider()
            stage.topics.forEachIndexed { index, topic ->
                if (index > 0) ListDivider(Modifier.padding(start = ROWS_INDENT))
                SharedTopicRow(topic, counts)
            }
        }
    }
}

@Composable
private fun SharedTopicRow(
    topic: PlanLinkTopic,
    counts: Boolean,
) {
    ListRow(
        headline = { Text(topic.name, fontWeight = FontWeight.Normal) },
        indent = ROWS_INDENT,
        leading = { StatusMark(MarkStatus.Todo) },
        meta = if (counts) ({ Text(lessonCount(topic.lessons.toInt())) }) else null,
    )
}
