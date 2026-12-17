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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatTotalDuration
import com.zoonk.api.models.PlanLinkOutline
import com.zoonk.api.models.PlanLinkTopic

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

/** Main's `SharedPlanPath`: a shared plan's topics on the rail, in the order they're studied. Nobody has walked it yet. */
@Composable
fun SharedPlanPath(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    val topics = outline.topics

    Column(modifier) {
        topics.forEachIndexed { index, topic ->
            val edge =
                when (index) {
                    0 -> RailEdge.Start
                    topics.lastIndex -> RailEdge.End
                    else -> null
                }
            SharedTopicRow(topic, edge, showLessonCounts = outline.estimatedMinutes == null)
        }
    }
}

@Composable
private fun SharedTopicRow(
    topic: PlanLinkTopic,
    edge: RailEdge?,
    showLessonCounts: Boolean,
) {
    val lessons = topic.lessons.toInt()

    ListRow(
        modifier = Modifier.rail(RailState.Ahead, edge, gap = railNode() / 2),
        headline = { Text(topic.name, fontWeight = FontWeight.SemiBold) },
        leading = { PlanStageNode(PlanStageProgress.NotStarted) },
        meta = if (showLessonCounts) ({ Text(pluralStringResource(R.plurals.plan_lesson_count, lessons, lessons)) }) else null,
        // Main's PathRowBody gives its titles 9rem. Scale the base size before multiplying because Android scales text nonlinearly.
        headlineBasis = with(LocalDensity.current) { 16.sp.toDp() * 9 },
    )
}
