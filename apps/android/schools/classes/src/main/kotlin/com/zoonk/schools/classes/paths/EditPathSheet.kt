package com.zoonk.schools.classes.paths

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.schools.R
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.api.models.PathStudent
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.nameStudents
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.PictureKind
import com.zoonk.android.R as ZoonkR

private const val MOST_GOALS = 6

/** One row of the paths about to be given. Nothing here is given until all of them are. */
@Composable
internal fun EditPathSheet(
    row: PathRow,
    asked: PathsAsked,
    model: PathsViewModel,
    app: SchoolsContainer,
    onClose: () -> Unit,
    /** Shows the one student's path in this one's place. */
    onOwn: (PathStudent) -> Unit,
) {
    VisitOf(model.changing)
    ActOn(model.swapped) { onClose() }

    TitledSheet(
        row.goal.name,
        onDismiss = onClose,
        line = nameStudents(row.students.map { it.name.short }),
        // Another student's path is read from its top.
        scroll = key(row.studentKeys) { rememberScrollState() },
    ) {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            for (stop in row.stops) {
                StopRow(
                    stop,
                    asked,
                    row.classSubjectId,
                    app,
                    action =
                        if (row.stops.size > 1) {
                            { StopButton(StopAction.TakeOut, stop.title) { model.takeOut(row, stop) } }
                        } else {
                            null
                        },
                )
            }
        }
        if (row.more.isNotEmpty() && row.stops.size < MOST_STOPS) {
            MoreStops {
                for (stop in row.more) {
                    StopRow(stop, asked, row.classSubjectId, app, action = {
                        StopButton(StopAction.Add, stop.title) { model.add(row, stop) }
                    })
                }
            }
        }
        if (row.goals.isNotEmpty()) Goals(row, model)
        if (row.students.size > 1) {
            PageSection(stringResource(R.string.school_place_students)) {
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    for (student in row.students) {
                        StudentRow(student) {
                            model.setApart(row, student)
                            onOwn(student)
                        }
                    }
                }
            }
        }
        TextButton({
            model.leaveOut(row)
            onClose()
        }, edge = ButtonEdge.Start) { Text(stringResource(R.string.school_path_drop)) }
    }
}

/** One of the students who share these activities, a press from activities of their own. */
@Composable
private fun StudentRow(
    student: PathStudent,
    onOwn: () -> Unit,
) = ByWidth { isNarrow ->
    val words = stringResource(R.string.school_path_own)
    val name = student.name.short
    val own: @Composable () -> Unit = {
        OutlinedButton(onOwn, Modifier.semantics { contentDescription = "$words, $name" }) { Text(words) }
    }
    ListRow(
        headline = { Text(name) },
        leading = { PersonFace(student.personId, student.name.initials, size = 36.dp) },
        footer = if (isNarrow) ({ Box(Modifier.fillMaxWidth(), Alignment.CenterEnd) { own() } }) else null,
        trailing = own.takeUnless { isNarrow },
    )
}

/** Other skills these students could work on in place of this one. */
@Composable
private fun Goals(
    row: PathRow,
    model: PathsViewModel,
) = PageSection(stringResource(R.string.school_path_something_else), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        for (goal in row.goals.take(MOST_GOALS)) {
            ListRow(
                headline = { Text(goal.name) },
                onClick = { model.pick(row, goal.id) },
                enabled = !model.isFinding,
                leading = { KindPicture(PictureKind.Practice, 32.dp, goal.picture) },
            )
        }
    }
    if (model.hasNotFound) Text(stringResource(ZoonkR.string.suggestion_save_failed))
}
