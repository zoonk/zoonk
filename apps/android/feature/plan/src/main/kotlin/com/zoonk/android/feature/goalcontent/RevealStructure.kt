package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.FoldedNames
import com.zoonk.android.feature.plan.PhaseRow
import com.zoonk.android.feature.plan.RailEdge
import com.zoonk.android.feature.plan.RailState
import com.zoonk.android.feature.plan.chapterTitle
import com.zoonk.android.feature.plan.findPlacePhase
import com.zoonk.android.feature.plan.isWritingAhead
import com.zoonk.android.feature.plan.optionalStudyLabel
import com.zoonk.android.feature.plan.phaseRail
import com.zoonk.android.feature.plan.phaseRowName
import com.zoonk.android.feature.plan.railLine
import com.zoonk.android.feature.plan.under
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.Syllabus
import com.zoonk.api.models.SyllabusSubject

/**
 * Main's `RevealStructure`: everything a new plan holds, in the groups the Plan shows it in: an exam's subjects, or the
 * path's phases. Each group opens to the names it holds, and nothing here leaves the screen or looks like it would.
 * Draw it once [syllabus] has answered, so the list doesn't swap kinds.
 */
@Composable
fun RevealStructure(
    plan: Plan,
    syllabus: Syllabus?,
    modifier: Modifier = Modifier,
) {
    if (syllabus != null && syllabus.hasSubjectPages) {
        RevealSubjects(syllabus, modifier)
    } else {
        RevealPath(plan, modifier)
    }
}

@Composable
private fun RevealPath(
    plan: Plan,
    modifier: Modifier,
) {
    val phases = plan.phases.filter { phase -> phase.chapters.any { it.title.isNotEmpty() } }
    if (phases.isEmpty()) return
    Column(modifier.fillMaxWidth().bleed(LIST_ITEM_INSET)) {
        phases.forEachIndexed { index, phase ->
            if (index > 0) ListDivider()
            RevealPhase(phase, open = index == 0)
        }
    }
}

/** Main's `PathPartRow`: a phase by what the learner can do once it's done, how many chapters it holds, opening to their names. */
@Composable
private fun RevealPhase(
    phase: PlanPhase,
    open: Boolean,
) {
    val names = phase.chapters.mapNotNull { it.title.takeIf(String::isNotEmpty) }
    var expanded by rememberSaveable(phase.index) { mutableStateOf(open) }
    Column {
        ListRow(
            headline = { Text(phaseRowName(phase)) },
            supporting = { Text(pluralStringResource(R.plurals.onboarding_course_chapters, names.size, names.size)) },
            onClick = { expanded = !expanded },
            expanded = expanded,
        )
        if (expanded) FoldedNames(names, indent = 0.dp)
    }
}

@Composable
private fun RevealSubjects(
    syllabus: Syllabus,
    modifier: Modifier,
) {
    val groups = groupSubjects(syllabus.subjects, modules = syllabus.kind == Syllabus.Kind.MODULES)
    val exam = syllabus.isExam

    BoxWithConstraints(modifier.fillMaxWidth()) {
        val withQuestions = maxWidth >= QUESTIONS_FROM
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionHeader(stringResource(if (exam) R.string.goalcontent_subjects else R.string.goalcontent_modules))
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                groups.forEach { group ->
                    val name = if (group.extra) optionalStudyLabel(syllabus.hasNotice == true, syllabus.examDocument) else group.name
                    if (name != null) {
                        SectionLabel(name, Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, top = 16.dp, bottom = 4.dp))
                    }
                    group.subjects.forEachIndexed { index, subject ->
                        if (index > 0) ListDivider()
                        RevealSubject(subject, withQuestions, module = !exam)
                    }
                }
            }
        }
    }
}

/** Opens to its topics' names, else its chapters'. */
@Composable
private fun RevealSubject(
    subject: SyllabusSubject,
    withQuestions: Boolean,
    module: Boolean,
) {
    // The learner's own choices say why a subject isn't planned; lessons still being written aren't their business yet.
    val notPlanned = subject.notPlannedReason != null && subject.notPlannedReason != "missing"
    val line =
        when {
            notPlanned -> {
                planOutsideReason(subject.notPlannedReason, module)
            }

            subject.topics.isNotEmpty() -> {
                pluralStringResource(R.plurals.goalcontent_topic_count, subject.topics.size, subject.topics.size)
            }

            subject.chapters.isNotEmpty() -> {
                pluralStringResource(
                    R.plurals.onboarding_course_chapters,
                    subject.chapters.size,
                    subject.chapters.size,
                )
            }

            else -> {
                null
            }
        }
    val questions = subject.questions?.toInt()?.takeIf { it > 0 && withQuestions }
    val names = subject.topics.map { it.name }.ifEmpty { subject.chapters.map { it.title } }
    var expanded by rememberSaveable(subject.key) { mutableStateOf(false) }

    Column {
        ListRow(
            headline = {
                Text(
                    subject.shortName,
                    color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
            },
            onClick = if (names.isNotEmpty()) ({ expanded = !expanded }) else null,
            expanded = if (names.isNotEmpty()) expanded else null,
            supporting = line?.let { { Text(it) } },
            meta =
                questions?.let {
                    {
                        Text(
                            pluralStringResource(R.plurals.goalcontent_question_count, it, it),
                            style = factsStyle(),
                            textAlign = layoutEnd(),
                            maxLines = 1,
                        )
                    }
                },
            chevronSpace = true,
        )
        if (expanded) FoldedNames(names, indent = 0.dp)
    }
}

/** Main's container width for the question count beside a subject's name: 32rem. */
private val QUESTIONS_FROM = 512.dp
