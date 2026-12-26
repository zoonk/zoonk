package com.zoonk.schools.writing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.MeetingsPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.android.R as ZoonkR

/** Starts a message with the class it's about, since that's where whoever it's for is. Only for whoever writes to families. */
@Composable
fun WriteMenu(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val here = LocalPeopleHere.current
    val school = here.school?.takeIf { it.keepsRecords && it.areas["messages"] == SchoolAreaAction.CHANGE } ?: return
    if (here.current?.kind != WhoAmIOutput.Kind.ADULT) return
    val resource = remember(school.id) { app.classes.list(school.id) }
    val state by resource.collectShown()
    val classes = state.value?.classes.orEmpty()
    if (classes.isEmpty()) return
    var isOpen by rememberSaveable { mutableStateOf(false) }

    fun write(classId: String?) {
        isOpen = false
        navigator.open(NewMessagePage(school.id, classId))
    }

    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = { navigator.open(MeetingsPage(school.id)) }) {
            Icon(painterResource(ZoonkR.drawable.ic_calendar_month), stringResource(R.string.school_meetings))
        }
        Box {
            OutlinedButton(onClick = { isOpen = true }, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_add) }) {
                Text(stringResource(R.string.school_writing_write))
            }
            DropdownMenu(isOpen, onDismissRequest = { isOpen = false }) {
                classes.forEach { DropdownMenuItem(text = { Text(it.name) }, onClick = { write(it.id) }) }
                if (school.areas["contacts"] == SchoolAreaAction.CHANGE) {
                    HorizontalDivider()
                    DropdownMenuItem(text = { Text(stringResource(R.string.school_messages_to_school)) }, onClick = { write(null) })
                }
            }
        }
    }
}
