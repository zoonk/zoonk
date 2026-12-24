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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RoomToAsk

private val COLUMN = 640.dp
private const val SHOWN = 5

/** What a teacher is about to ask and how the class answers. One press starts it. */
@Composable
internal fun RoomStart(
    room: RoomToAsk,
    onSkill: (String?) -> Unit,
    onStart: (usesCards: Boolean) -> Unit,
    onClose: () -> Unit,
) {
    val set = room.set
    val isTest = set?.testId != null
    var usesCards by rememberSaveable { mutableStateOf(room.offersCards) }

    TaskScaffold(
        onClose = onClose,
        title = { Text(room.className) },
        bottomBar =
            if (set == null) {
                null
            } else {
                {
                    TaskActionBar {
                        TaskActions { main ->
                            Button(onClick = { onStart(usesCards && room.offersCards) }, main) {
                                Text(stringResource(R.string.school_room_start))
                            }
                        }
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
            if (!isTest && room.skills.size > 1) {
                val tabs = room.skills.map { FilterTab(it.id, it.name, 0, it.id == set?.skillId) }
                FilterChips(tabs, stringResource(R.string.school_room_skills), onSelect = onSkill, wrap = true)
            }
            if (set == null) {
                Text(
                    stringResource(R.string.school_room_nothing),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
                return@Column
            }
            PageTitleRow(set.title)
            if (!isTest) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    set.questions.take(SHOWN).forEachIndexed { index, question ->
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                "${index + 1}",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyLarge,
                            )
                            ItemLine(question.question, Modifier.weight(1f), MaterialTheme.typography.bodyLarge)
                        }
                    }
                }
                if (room.offersCards) {
                    SelectionChips {
                        SelectionChip(stringResource(R.string.school_room_cards), usesCards, { usesCards = true }, role = Role.RadioButton)
                        SelectionChip(
                            stringResource(R.string.school_room_hands),
                            !usesCards,
                            { usesCards = false },
                            role = Role.RadioButton,
                        )
                    }
                }
            }
        }
    }
}
