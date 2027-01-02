package com.zoonk.schools.attendance

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.ui.CardHolder
import com.zoonk.schools.ui.CardsCamera

/** The class holds up its cards, any side up, and the phone goes over them. Nothing is saved from here: it only fills in the faces. */
@Composable
internal fun RollCards(
    roll: SeeRollOutput,
    seen: Set<String>,
    onSeen: (Collection<String>) -> Unit,
    onCancel: () -> Unit,
    onDone: () -> Unit,
) {
    val holders =
        remember(roll) {
            roll.students.mapNotNull { one -> one.number?.let { it.toInt() to CardHolder(one.enrollmentId, one.name.short) } }.toMap()
        }
    BackHandler(onBack = onCancel)
    TaskScaffold(
        onClose = onCancel,
        title = { Text(roll.className) },
        bottomBar = {
            TaskActionBar {
                TaskActions { main -> Button(onDone, main) { Text(stringResource(R.string.school_attendance_see_missing)) } }
            }
        },
    ) { bars ->
        Column(Modifier.padding(bars).fillMaxSize()) {
            CardsCamera(
                holders,
                read = seen,
                round = "roll",
                onRead = { cards -> onSeen(cards.map { it.first }) },
                Modifier.fillMaxWidth().weight(1f),
            )
            Readout(
                stringResource(R.string.school_attendance_here, seen.size, roll.students.size),
                Modifier.padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite },
                MaterialTheme.typography.displaySmall,
            )
        }
    }
}
