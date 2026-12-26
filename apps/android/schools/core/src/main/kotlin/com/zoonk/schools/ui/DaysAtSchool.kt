package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeStudentDaysOutput
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State

/** A student's attendance this term in squares, a week to a column, on a teacher's page and a family's. Nothing before the first day. */
@Composable
fun DaysAtSchool(read: SeeStudentDaysOutput) {
    if (read.days.isEmpty()) return

    @Composable
    fun count(
        words: Int,
        state: State,
    ): String = read.days.count { it.state == state }.let { pluralStringResource(words, it, it) }

    val missed = "${count(R.plurals.school_student_days_away, State.AWAY)}, ${count(R.plurals.school_student_days_late, State.LATE)}"
    val said = "$missed, ${count(R.plurals.school_student_days_here, State.HERE)}"
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            SectionHeader(stringResource(R.string.school_student_days), Modifier.weight(1f))
            Text(
                missed,
                Modifier.semantics { contentDescription = said },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
            )
        }
        DayCells(read.days)
    }
}
