package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.toTopicWords
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PathEffect

/**
 * Main's `PlanEffectDiff`: what a plan change does, the chapters it moves, the lessons it adds and takes out and the
 * topics they're from, or whom the lessons ahead are written for. [repriced] says the plan changed since the learner saw the card, to answer
 * again; [summary] false leaves the lesson counts to the screen's own sentence.
 */
@Composable
fun PlanEffectDiff(
    effect: PathEffect?,
    modifier: Modifier = Modifier,
    repriced: Boolean = false,
    summary: Boolean = true,
    title: String? = null,
) {
    val audience = effect?.let { audienceText(it) }
    val moves = effect != null && effect.lessonsAdded + effect.lessonsRemoved > 0
    val topics = effect?.topics.orEmpty()

    val chapters = effect?.chapters

    if (!repriced && audience == null && !moves && chapters == null) return

    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (repriced) {
            Text(
                text = stringResource(if (effect != null) R.string.plan_effect_numbers_different else R.string.plan_stays_as_it_is),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
            )
        }
        audience?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
        chapters?.let { MovedChapters(it) }
        if (moves && audience == null && chapters == null) {
            if (summary) LessonCounts(effect)
            val names = topicNames(topics)
            if (topics.isNotEmpty() && title?.contains(names) != true) {
                Text(names, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun LessonCounts(effect: PathEffect) {
    val added = effect.lessonsAdded.toInt()
    val removed = effect.lessonsRemoved.toInt()
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        if (added > 0) Text(pluralStringResource(R.plurals.plan_effect_lessons_added, added, added), style = MaterialTheme.zoonkType.data)
        if (removed > 0) {
            Text(pluralStringResource(R.plurals.plan_effect_lessons_removed, removed, removed), style = MaterialTheme.zoonkType.data)
        }
    }
}

/** Main's `useTopicNames`: the first few topics, then how many more; a change never lists every topic. */
@Composable
internal fun topicNames(topics: List<String>): String {
    val named = topics.take(TOPICS_NAMED).map { stringResource(R.string.plan_topic_quoted, toTopicWords(it)) }
    val more = topics.size - named.size
    return if (more ==
        0
    ) {
        joinList(named)
    } else {
        pluralStringResource(R.plurals.plan_change_names_and_more_topics, more, named.joinToString(", "), more)
    }
}

private const val TOPICS_NAMED = 3

/** Main's `useAudienceText`: what switching whom the lessons are written for does. */
@Composable
private fun audienceText(effect: PathEffect): String? {
    val audience = effect.audience ?: return null
    return stringResource(
        if (audience.after.value == PRACTITIONER) R.string.plan_effect_audience_practitioner else R.string.plan_effect_audience_general,
    )
}
