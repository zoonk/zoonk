package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.schools.api.models.MarkScale
import com.zoonk.schools.api.models.OpenPathsOutputSubjectsInner
import com.zoonk.schools.api.models.PaperFacts
import com.zoonk.schools.api.models.PaperFactsStudentsInner
import com.zoonk.schools.api.models.PlaceWords
import com.zoonk.schools.data.isMarked

/** How a student's year ended, once the school shared it: the word for it, and what each subject added up to. */
@Composable
fun YearResult(
    paper: PaperFacts,
    scale: MarkScale?,
    row: @Composable (subject: OpenPathsOutputSubjectsInner, year: Double) -> Unit,
) {
    val student = paper.students.firstOrNull() ?: return
    val ended = student.outcome?.let(paper.words::nameOf)
    val years = if (scale.isMarked) student.subjects.associate { it.id to it.year } else emptyMap()
    val marked = paper.subjects.mapNotNull { subject -> years[subject.id]?.let { subject to it } }
    if (ended == null && marked.isEmpty()) return

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(paper.words.year)
        ended?.let { Text(it, style = MaterialTheme.typography.titleMedium) }
        if (marked.isNotEmpty()) DayRows(marked) { (subject, year) -> row(subject, year) }
    }
}

private fun PlaceWords.nameOf(outcome: PaperFactsStudentsInner.Outcome): String? =
    when (outcome) {
        PaperFactsStudentsInner.Outcome.FAILED -> stays

        PaperFactsStudentsInner.Outcome.PASSED -> passed

        PaperFactsStudentsInner.Outcome.PASSED_BY_COUNCIL -> passedByCouncil

        PaperFactsStudentsInner.Outcome.PLAN -> plan

        PaperFactsStudentsInner.Outcome.RECOVERY -> recovery

        // Only credits count there, or this build has no word for it.
        PaperFactsStudentsInner.Outcome.CREDITS, PaperFactsStudentsInner.Outcome.UNKNOWN_DEFAULT_OPEN_API -> null
    }
