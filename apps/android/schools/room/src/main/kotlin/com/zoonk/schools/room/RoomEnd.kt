package com.zoonk.schools.room

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.data.RoomRun
import com.zoonk.schools.data.RoomStore
import com.zoonk.schools.ui.ClassGoalLine
import com.zoonk.schools.ui.SavedOnPhone

private val COLUMN = 640.dp

/** How the class did with each question, with nobody's name. */
@Composable
internal fun RoomEnd(
    run: RoomRun,
    store: RoomStore,
    onClose: () -> Unit,
) {
    val isWaiting by remember(run.id) { store.isWaiting(run.id) }.collectAsStateWithLifecycle(false)
    val leave = {
        store.close()
        onClose()
    }
    TaskScaffold(
        onClose = leave,
        title = { Text(stringResource(R.string.school_class_ask)) },
        bottomBar = {
            TaskActionBar {
                TaskActions { main ->
                    if (!run.isTest) OutlinedButton(onClick = store::close) { Text(stringResource(R.string.school_room_ask_more)) }
                    Button(leave, main) { Text(stringResource(R.string.school_attendance_done)) }
                }
            }
        },
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .verticalScroll(rememberBarScrollState())
                .centeredColumn(COLUMN)
                .padding(pagePadding()),
            Arrangement.spacedBy(24.dp),
        ) {
            PageTitleRow(run.set.title)
            if (isWaiting) SavedOnPhone()
            if (run.isRace) RaceTrack(run.places(), isOver = true)
            if (!run.isTest && !run.countsTables) {
                run.asked.filter { it.isShown }.forEach { asked ->
                    val question = run.find(asked.questionId) ?: return@forEach
                    val right = asked.bars(question)[question.right.toInt()]
                    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                        ItemLine(question.question, style = MaterialTheme.typography.bodyLarge)
                        if (asked.answered > 0) {
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Meter(right.toFloat() / asked.answered, Modifier.weight(1f))
                                Text(
                                    stringResource(R.string.school_attendance_here, right, asked.answered),
                                    style = MaterialTheme.zoonkType.data,
                                )
                            }
                        }
                    }
                }
            }
            if (!run.isTest && !isWaiting) RoundForTheWeek(store, run.room.classId)
        }
    }
}

/** What the round did for the class's week. It comes under everything else, and never with no signal. */
@Composable
private fun RoundForTheWeek(
    store: RoomStore,
    classId: String,
) {
    val share by produceState<Float?>(null, classId) { value = store.goalOf(classId) }
    share?.let { ClassGoalLine(it) }
}
