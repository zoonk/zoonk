package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.FoldedNames
import com.zoonk.android.feature.plan.phaseRowName
import com.zoonk.android.feature.plan.walkedPhases
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.PathPhase
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.Plan

val PathSyllabus.revealSubjects: List<PathSyllabusSubject>
    get() =
        if (isExam && hasSubjectPages) {
            subjects.filter { it.notPlannedReason == null || it.notPlannedReason == PathSyllabusSubject.NotPlannedReason.MISSING }
        } else {
            emptyList()
        }

val PathPhase.revealChapters: List<String>
    get() = chapters.mapNotNull { it.title.takeIf(String::isNotEmpty) }

@Composable
fun RevealStructure(
    plan: Plan,
    syllabus: PathSyllabus?,
    modifier: Modifier = Modifier,
) {
    val subjects = syllabus?.revealSubjects.orEmpty()
    Column(modifier.fillMaxWidth().bleed(LIST_ITEM_INSET)) {
        if (subjects.isNotEmpty()) {
            subjects.forEachIndexed { index, subject ->
                if (index > 0) ListDivider()
                val topics = subject.topics.isNotEmpty()
                RevealPart(
                    id = subject.key,
                    name = subject.shortName,
                    names = if (topics) subject.topics.map { it.name } else subject.chapters.map { it.title },
                    topics = topics,
                    open = index == 0,
                )
            }
        } else {
            plan.walkedPhases.filter { it.revealChapters.isNotEmpty() }.forEachIndexed { index, phase ->
                if (index > 0) ListDivider()
                RevealPart(phase.index.toString(), phaseRowName(phase), phase.revealChapters, topics = false, open = index == 0)
            }
        }
    }
}

@Composable
private fun RevealPart(
    id: String,
    name: String,
    names: List<String>,
    topics: Boolean,
    open: Boolean,
) {
    var expanded by rememberSaveable(id) { mutableStateOf(open) }
    val count = if (topics) R.plurals.goalcontent_topic_count else R.plurals.onboarding_course_chapters
    Column {
        ListRow(
            headline = { Text(name) },
            onClick = if (names.isNotEmpty()) ({ expanded = !expanded }) else null,
            expanded = if (names.isNotEmpty()) expanded else null,
            supporting = if (names.isNotEmpty()) ({ Text(pluralStringResource(count, names.size, names.size)) }) else null,
        )
        if (expanded && names.isNotEmpty()) FoldedNames(names, indent = 0.dp)
    }
}
