package com.zoonk.schools.classes.paths

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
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
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.data.PathsStore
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
    paths: PathsStore,
    onClose: () -> Unit,
) {
    VisitOf(model.changing)
    ActOn(model.swapped) { onClose() }

    TitledSheet(row.goal.name, onDismiss = onClose) {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            for (stop in row.stops) {
                StopRow(
                    stop,
                    asked,
                    row.classSubjectId,
                    paths,
                    action =
                        if (row.stops.size > 1) {
                            { StopButton(StopAction.TakeOut, stop.title) { model.edit(PathEdit.TakeOut(row.id, stop.key)) } }
                        } else {
                            null
                        },
                )
            }
        }
        if (row.more.isNotEmpty() && row.stops.size < MOST_STOPS) {
            MoreStops {
                for (stop in row.more) {
                    StopRow(stop, asked, row.classSubjectId, paths, action = {
                        StopButton(StopAction.Add, stop.title) { model.edit(PathEdit.Add(row.id, stop.key)) }
                    })
                }
            }
        }
        if (row.goals.isNotEmpty()) Goals(row, model)
        if (row.students.size > 1) {
            PageSection(stringResource(R.string.school_place_students)) {
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    for (student in row.students) {
                        ListRow(
                            headline = { Text(student.name.short) },
                            leading = { PersonFace(student.personId, student.name.initials, size = 36.dp) },
                            trailing = {
                                OutlinedButton({
                                    model.edit(PathEdit.Split(row.id, student.personId))
                                    onClose()
                                }) { Text(stringResource(R.string.school_path_own)) }
                            },
                        )
                    }
                }
            }
        }
        TextButton({
            model.edit(PathEdit.Drop(row.id))
            onClose()
        }, edge = ButtonEdge.Start) { Text(stringResource(R.string.school_path_drop)) }
    }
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
