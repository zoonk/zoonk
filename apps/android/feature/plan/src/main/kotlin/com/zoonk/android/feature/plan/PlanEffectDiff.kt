package com.zoonk.android.feature.plan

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
import com.zoonk.api.models.PlanEffect

/**
 * Main's `PlanEffectDiff`: what a plan change does, the lessons it adds and takes out and the topics they're from, or
 * whom the lessons ahead are written for. [repriced] says the plan changed since the learner saw the card, to answer
 * again; [summary] false leaves the lesson counts to the screen's own sentence.
 */
@Composable
fun PlanEffectDiff(
    effect: PlanEffect?,
    modifier: Modifier = Modifier,
    repriced: Boolean = false,
    summary: Boolean = true,
) {
    val audience = effect?.let { audienceText(it) }
    val moves = effect != null && effect.lessonsAdded + effect.lessonsRemoved > 0
    val topics = effect?.topics.orEmpty()

    if (!repriced && audience == null && !moves) return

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
        if (moves && audience == null) {
            if (summary) LessonCounts(effect)
            if (topics.isNotEmpty()) {
                Text(topicNames(topics), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun LessonCounts(effect: PlanEffect) {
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
    val names = topics.map(::toTopicWords)
    val named = names.take(TOPICS_NAMED)
    val more = names.size - named.size
    return if (more ==
        0
    ) {
        joinList(named)
    } else {
        pluralStringResource(R.plurals.plan_change_names_and_more_topics, more, named.joinToString(", "), more)
    }
}

private const val TOPICS_NAMED = 3

/** Main's `useAudienceText`: a switch the app offered says what it came from in the same sentence as what it does. */
@Composable
private fun audienceText(effect: PlanEffect): String? {
    val audience = effect.audience ?: return null
    val practitioner = audience.after.value == PRACTITIONER
    val cause = audience.cause?.value
    return stringResource(
        when {
            cause == "background" && practitioner -> R.string.plan_effect_audience_practitioner_background
            cause == "background" -> R.string.plan_effect_audience_general_background
            cause == "goDeeper" && practitioner -> R.string.plan_effect_audience_practitioner_go_deeper
            cause == "hardLessons" && !practitioner -> R.string.plan_effect_audience_general_hard_lessons
            practitioner -> R.string.plan_effect_audience_practitioner
            else -> R.string.plan_effect_audience_general
        },
    )
}
