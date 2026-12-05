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
import com.zoonk.android.feature.plan.ChapterRow
import com.zoonk.android.feature.plan.LeftOutTopicsLine
import com.zoonk.android.feature.plan.LeftOutTopicsRow
import com.zoonk.android.feature.plan.PhaseRow
import com.zoonk.android.feature.plan.RailEdge
import com.zoonk.android.feature.plan.RailState
import com.zoonk.android.feature.plan.findPlacePhase
import com.zoonk.android.feature.plan.hasPhaseTopics
import com.zoonk.android.feature.plan.isWritingAhead
import com.zoonk.android.feature.plan.optionalStudyLabel
import com.zoonk.android.feature.plan.phaseRail
import com.zoonk.android.feature.plan.under
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.Syllabus
import com.zoonk.api.models.SyllabusSubject

/**
 * Main's `RevealStructure`: everything a new plan holds, in the groups the Plan shows it in: an exam's subjects with
 * their topics, or the path's phases with their chapters. Each group opens in place, and nothing here leaves the
 * screen: changing the plan is "Adjust plan". Draw it once [syllabus] has answered, so the list doesn't swap kinds.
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
    val phases = plan.phases
    if (phases.isEmpty()) return
    val only = phases.singleOrNull()
    val chapters = only?.chapters.orEmpty().filterNot { it.isWritingAhead }
    val alignChevron = phases.any { it.hasPhaseTopics() }

    val place = findPlacePhase(phases)
    val title = stringResource(R.string.plan_your_path)
    // Main's sr-only "Your path": TalkBack finds the section by its heading; nothing is drawn.
    Column(modifier.fillMaxWidth()) {
        Box(
            Modifier.size(1.dp).semantics {
                heading()
                contentDescription = title
            },
        )
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            if (only != null && chapters.isNotEmpty()) {
                chapters.forEach { ChapterRow(it, links = null, indent = 0.dp) }
                LeftOutTopicsRow(only.leftOut, indent = 0.dp)
            } else {
                phases.forEachIndexed { index, phase ->
                    val edge =
                        when (index) {
                            0 -> RailEdge.Start
                            phases.lastIndex -> RailEdge.End
                            else -> null
                        }
                    RevealPhase(plan, phase, alignChevron, phaseRail(phase, place), edge)
                }
            }
        }
    }
}

/** Every chapter of the phase, then the topics the plan's date leaves out, with no challenge: the Plan says when each comes. */
@Composable
private fun RevealPhase(
    plan: Plan,
    phase: PlanPhase,
    alignChevron: Boolean,
    rail: RailState,
    edge: RailEdge?,
) {
    if (!phase.hasPhaseTopics()) {
        PhaseRow(plan, phase, line = null, alignChevron = alignChevron, rail = rail, edge = edge, monthly = true)
        return
    }

    var expanded by rememberSaveable(phase.index) { mutableStateOf(false) }
    Column {
        PhaseRow(
            plan,
            phase,
            line = null,
            onClick = { expanded = !expanded },
            expanded = expanded,
            leftOutTopics = phase.leftOut.size,
            rail = if (rail == RailState.Place && expanded) RailState.Walked else rail,
            edge = edge.takeUnless { expanded && it == RailEdge.End },
            monthly = true,
        )
        if (expanded) {
            phase.chapters.filterNot { it.isWritingAhead }.forEach { ChapterRow(it, links = null, indent = 0.dp, rail = rail) }
            LeftOutTopicsRow(phase.leftOut, indent = 0.dp, rail = rail.under())
        }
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

/** Opens in place to its topics by heading, each opening to its chapters, or straight to its chapters without topics. */
@Composable
private fun RevealSubject(
    subject: SyllabusSubject,
    withQuestions: Boolean,
    module: Boolean,
) {
    val notPlanned = subject.notPlannedReason != null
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
    val opens = subject.topics.isNotEmpty() || subject.chapters.isNotEmpty() || subject.leftOut.isNotEmpty()
    var expanded by rememberSaveable(subject.key) { mutableStateOf(false) }

    Column {
        ListRow(
            headline = {
                Text(
                    subject.shortName,
                    color = if (notPlanned) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
            },
            onClick = if (opens) ({ expanded = !expanded }) else null,
            expanded = if (opens) expanded else null,
            // Open, the fold under it names what the left-out line counts.
            supporting =
                if (line == null && (subject.leftOut.isEmpty() || expanded)) {
                    null
                } else {
                    {
                        line?.let { Text(it) }
                        if (!expanded) LeftOutTopicsLine(subject.leftOut.size)
                    }
                },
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
        if (opens && expanded) {
            SubjectContents(subject)
            LeftOutTopicsRow(subject.leftOut, indent = 0.dp)
        }
    }
}

@Composable
private fun SubjectContents(subject: SyllabusSubject) {
    Column(Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, bottom = 8.dp)) {
        if (subject.topics.isEmpty()) {
            subject.chapters.forEach { TopicChapterLink(it, actions = null) }
            return@Column
        }

        val showFrequency = setsApart(subject.topics.map { it.frequency })
        val digits =
            subject.topics.size
                .toString()
                .length
        splitByHeading(subject.topics).forEach { run ->
            if (run.heading != null) SectionLabel(run.heading, Modifier.padding(top = 12.dp, bottom = 4.dp))
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                groupTopics(run.topics) { it.name }.forEachIndexed { index, group ->
                    if (index > 0) ListDivider()
                    TopicGroupRow(group, showFrequency, actions = null, countDigits = digits)
                }
            }
        }
    }
}

/** Main's container width for the question count beside a subject's name: 32rem. */
private val QUESTIONS_FROM = 512.dp
