package com.zoonk.schools.writing

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.MeetingsPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.FoundStudent
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.MOST_SEARCH_LETTERS
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.TalkRow
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.findStudents
import com.zoonk.android.R as ZoonkR

/** Starts a message with the class it's about, since that's where whoever it's for is. Only for whoever writes to families. */
@Composable
fun WriteMenu(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    family: @Composable () -> Unit,
) {
    val here = LocalPeopleHere.current
    val school = here.school?.takeIf { it.keepsRecords && it.areas["messages"] == SchoolAreaAction.CHANGE }
    if (school == null || here.current?.kind != WhoAmIOutput.Kind.ADULT) {
        family()
        return
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedIconButton(onClick = { navigator.open(MeetingsPage(school.id)) }) {
            Icon(painterResource(ZoonkR.drawable.ic_calendar_month), stringResource(R.string.school_meetings))
        }
        OutlinedButton(onClick = { navigator.open(AddressPage(school.id)) }, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_edit) }) {
            Text(stringResource(R.string.school_writing_write))
        }
    }
}

@Composable
internal fun ChooseFamily(
    page: AddressPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onTalk: (String) -> Unit,
) {
    val school = LocalPeopleHere.current.school?.takeIf { it.id == page.school } ?: return
    val resource = remember(school.id) { app.classes.list(school.id) }
    val state by resource.collectShown()
    val talks by app.talks.talks.collectShown()
    val search = rememberTextFieldState()
    val query = search.text.toString().trim()
    ResourcePage(stringResource(R.string.school_messages), resource, state, onBack = { navigator.back() }) { list ->
        PageColumn {
            ThingHead(stringResource(R.string.school_writing_address))
            OutlinedTextField(
                search,
                Modifier.fillMaxWidth(),
                placeholder = { Text(stringResource(R.string.school_writing_name)) },
                maxLength = MOST_SEARCH_LETTERS,
            )
            val found = findStudents(app.classes, school.id, query)
            if (found is LoadState.Loaded) {
                if (found.value.isEmpty()) Text(stringResource(R.string.school_writing_not_found))
                DayRows(found.value) { student ->
                    FoundStudent(student, family = true) {
                        navigator.open(NewMessagePage(school.id, student.classes.first().id, student.id))
                    }
                }
                return@PageColumn
            }
            val classes = list.classes.filter { it.name.contains(query, ignoreCase = true) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                for (one in classes) {
                    ClassCircle(one.name, Modifier.clickable { navigator.open(NewMessagePage(school.id, one.id)) }, size = 64.dp)
                }
            }
            if (school.areas["contacts"] == SchoolAreaAction.CHANGE && query.isEmpty()) {
                TextButton({
                    navigator.open(NewMessagePage(school.id))
                }, edge = ButtonEdge.Start) { Text(stringResource(R.string.school_messages_to_school)) }
            }
            val recent =
                talks.value.orEmpty().filter {
                    it.schoolId == school.id && it.audience == null &&
                        (
                            it.name.orEmpty().contains(query, ignoreCase = true) ||
                                it.children.any { child -> child.contains(query, ignoreCase = true) }
                        )
                }
            if (query.isEmpty() && classes.isEmpty() && recent.isEmpty() && (talks is LoadState.Loaded || talks == LoadState.Empty)) {
                SchoolCover(stringResource(R.string.school_messages_none), PictureKind.Message, ground = CoverGround.Unwritten)
            }
            DayRows(recent) { talk -> TalkRow(talk, school, isSeveral = false) { onTalk(talk.id) } }
        }
    }
}
