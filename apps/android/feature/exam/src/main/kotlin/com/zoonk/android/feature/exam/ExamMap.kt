package com.zoonk.android.feature.exam

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.FrequencyChip
import com.zoonk.android.feature.goalcontent.questionsSource
import com.zoonk.android.feature.goalcontent.setsApart
import com.zoonk.android.feature.goalcontent.subjectScore
import com.zoonk.android.ui.components.Facts
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.api.models.ExamMap
import com.zoonk.api.models.ExamMapSubjectsInner
import com.zoonk.api.models.ExamMapSubjectsInnerTopicsInner

/**
 * Main's `ExamMapSection`, for an exam with no format: its subjects, under the notice's groups, each opening to its
 * topics, with "Asked a lot" only where it sets some apart and where the question counts come from.
 */
@Composable
internal fun ExamMapSection(map: ExamMap) {
    if (map.subjects.isEmpty()) return
    val showFrequency = setsApart(map.subjects.map { it.frequency == ExamMapSubjectsInner.Frequency.HIGH })

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.exam_map_title))
        groupMap(map.subjects).forEach { (name, subjects) ->
            if (name != null) SectionLabel(name, Modifier.padding(top = 8.dp))
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                subjects.forEachIndexed { index, subject ->
                    if (index > 0) ListDivider()
                    SubjectRow(subject, showFrequency, map.hasFrequency)
                }
            }
        }
        map.questionsSource?.let { source ->
            LinkText(
                questionsSource(source.edition, source.url),
                Modifier.padding(top = 4.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** Main's `groupSubjects` without modules: subjects with no group first, then the notice's groups in its order. */
private fun groupMap(subjects: List<ExamMapSubjectsInner>): List<Pair<String?, List<ExamMapSubjectsInner>>> =
    subjects
        .map { it.group.orEmpty() }
        .distinct()
        .sortedBy { it.isNotEmpty() }
        .map { group -> group.ifEmpty { null } to subjects.filter { it.group.orEmpty() == group } }

@Composable
private fun SubjectRow(
    subject: ExamMapSubjectsInner,
    showFrequency: Boolean,
    hasFrequency: Boolean,
) {
    var expanded by rememberSaveable(subject.name) { mutableStateOf(false) }
    val score = subjectScore(null, subject.qualifyingParts, subject.group)
    val weight = subjectWeight(subject)
    val frequent = showFrequency && subject.frequency == ExamMapSubjectsInner.Frequency.HIGH

    Column {
        ListRow(
            headline = { Text(subject.name) },
            supporting = if (score.isEmpty()) null else ({ Facts(score) }),
            onClick = { expanded = !expanded },
            expanded = expanded,
            meta =
                if (frequent || weight != null) {
                    {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            if (frequent) FrequencyChip()
                            weight?.let { Text(it, style = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum")) }
                        }
                    }
                } else {
                    null
                },
        )
        if (expanded) Topics(subject.topics, hasFrequency)
    }
}

@Composable
private fun subjectWeight(subject: ExamMapSubjectsInner): String? {
    val questions = subject.questions
    val share = subject.share
    return when {
        questions != null -> pluralStringResource(R.plurals.exam_questions, questions.toInt(), questions.toInt())
        share != null && share > 0 -> stringResource(R.string.goalcontent_share_of_exam, formatPercent(share, currentLocale()))
        else -> null
    }
}

@Composable
private fun Topics(
    topics: List<ExamMapSubjectsInnerTopicsInner>,
    hasFrequency: Boolean,
) {
    val showFrequency = setsApart(topics.map { it.frequency == ExamMapSubjectsInnerTopicsInner.Frequency.HIGH })
    val pastExams = showFrequency || topics.any { it.appearances != null }

    Column(
        Modifier.fillMaxWidth().padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, bottom = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        topics.forEach { topic ->
            Row(
                Modifier.fillMaxWidth().padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Text(topic.name, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                val appearances = topic.appearances
                if (appearances != null) {
                    Text(
                        pluralStringResource(R.plurals.exam_topic_times, appearances.toInt(), appearances.toInt()),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum"),
                    )
                } else if (showFrequency && topic.frequency == ExamMapSubjectsInnerTopicsInner.Frequency.HIGH) {
                    FrequencyChip()
                }
            }
        }
        if (hasFrequency && pastExams) {
            Text(
                stringResource(R.string.exam_map_from_past_exams),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}
