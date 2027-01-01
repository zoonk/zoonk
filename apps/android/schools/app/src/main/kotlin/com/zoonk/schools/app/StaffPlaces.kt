package com.zoonk.schools.app

import android.net.Uri
import androidx.annotation.StringRes
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.keyboardRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListPeopleInput
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.classes.AllClassesPage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FacesPicture
import com.zoonk.schools.ui.FoundStudent
import com.zoonk.schools.ui.InBrowserIcon
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.MOST_SEARCH_LETTERS
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.findStudents
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.android.R as ZoonkR

@Composable
internal fun StaffMenu(
    school: WhoAmIOutputSchoolsInner,
    close: () -> Unit,
) {
    val web = rememberOpenSchoolPage()
    if (school.hasLibrary && school.runsSchool) {
        DropdownMenuItem(
            text = { Text(stringResource(R.string.school_place_library)) },
            onClick = {
                close()
                web("library")
            },
        )
    }
    val areas = school.areas
    if (areas["settings"] == SchoolAreaAction.CHANGE || areas["classes"] == SchoolAreaAction.CHANGE ||
        ("money" in areas && !school.onlyPays) || listOf("exports", "roles", "history").any { it in areas }
    ) {
        DropdownMenuItem(
            text = { Text(stringResource(R.string.school_place_settings)) },
            onClick = {
                close()
                web("settings")
            },
        )
    }
}

@Composable
internal fun StaffActions(
    app: SchoolsContainer,
    school: WhoAmIOutputSchoolsInner,
    navigator: SchoolNavigator,
) {
    val web = rememberOpenSchoolPage()
    val day by app.today.teacher.collectShown()
    if (navigator.place == Place.Today && day.value?.hasClasses == true) {
        IconButton({ web("week") }) {
            Icon(painterResource(ZoonkR.drawable.ic_calendar_month), stringResource(R.string.school_today_week))
        }
    }
    // The school's own page has the field for it.
    if (navigator.place == Place.School) return
    var finding by rememberSaveable { mutableStateOf(false) }
    val title = stringResource(R.string.school_place_search)
    IconButton({ finding = true }) { Icon(painterResource(ZoonkR.drawable.ic_search), title) }
    if (finding) FindAtSchool(app, school, navigator) { finding = false }
}

/** One width for a place, a class and a face, so their names stand in one line. */
private val FOUND_MARK = 40.dp

@Composable
private fun FindAtSchool(
    app: SchoolsContainer,
    school: WhoAmIOutputSchoolsInner,
    navigator: SchoolNavigator,
    close: () -> Unit,
) {
    val typed = rememberTextFieldState()
    val text = typed.text.toString().trim()
    val classes =
        if ("classes" in school.areas) {
            app.classes
                .list(school.id)
                .collectShown()
                .value.value
                ?.classes
                .orEmpty()
        } else {
            emptyList()
        }
    val places = placesOf(LocalPeopleHere.current)
    TitledSheet(stringResource(R.string.school_place_search), onDismiss = close) {
        OutlinedTextField(
            typed,
            Modifier.fillMaxWidth(),
            placeholder = { Text(stringResource(R.string.school_place_find)) },
            leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_search) },
            maxLength = MOST_SEARCH_LETTERS,
        )
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            val matches = classes.filter { it.name.contains(text, ignoreCase = true) }
            val options = places.filter { stringResource(it.label).contains(text, ignoreCase = true) }
            for (place in options) {
                ListRow(
                    headline = { Text(stringResource(place.label)) },
                    leading = {
                        Box(Modifier.size(FOUND_MARK), Alignment.Center) {
                            Icon(painterResource(place.icon), null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    },
                    onClick = {
                        close()
                        navigator.show(place)
                    },
                )
            }
            for (one in matches) {
                ListRow(
                    headline = { Text(one.name) },
                    leading = { ClassCircle(one.name, size = FOUND_MARK, isNamed = true) },
                    onClick = {
                        close()
                        navigator.open(ClassPage(one.id, one.name))
                    },
                )
            }
            val found = if ("classes" in school.areas) findStudents(app.classes, school.id, text) else LoadState.Idle
            if (found is LoadState.Loaded) {
                if (matches.isEmpty() && options.isEmpty() &&
                    found.value.isEmpty()
                ) {
                    Text(stringResource(R.string.school_today_nobody_found), Modifier.padding(horizontal = LIST_ITEM_INSET))
                }
                for (student in found.value) {
                    FoundStudent(student, family = false) {
                        close()
                        navigator.open(StudentPage(student.id, student.name))
                    }
                }
            } else if (text.isNotEmpty() && "classes" in school.areas) {
                val talks =
                    if (Place.Messages in places) {
                        app.talks.talks
                            .collectShown()
                            .value.value
                            .orEmpty()
                    } else {
                        emptyList()
                    }
                val children =
                    talks
                        .filter {
                            it.schoolId == school.id && it.childIds.size == it.children.size
                        }.flatMap { it.childIds.zip(it.children) }
                        .distinctBy { it.first }
                        .filter { it.second.contains(text, ignoreCase = true) }
                for ((id, name) in children) {
                    ListRow(
                        headline = { Text(name) },
                        leading = { PersonFace(id, initialsOf(name)) },
                        onClick = {
                            close()
                            navigator.open(StudentPage(id, name))
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun StaffIndex(content: @Composable ColumnScope.() -> Unit) {
    TabRootScaffold { padding -> Box(Modifier.padding(padding)) { PageColumn(content = content) } }
}

@Composable
internal fun SchoolIndex(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val school = LocalPeopleHere.current.school ?: return
    val web = rememberOpenSchoolPage()
    val classes =
        if ("classes" in school.areas) {
            app.classes
                .list(school.id)
                .collectShown()
                .value.value
                ?.classes
                .orEmpty()
        } else {
            emptyList()
        }
    var finding by rememberSaveable { mutableStateOf(false) }
    if (finding) FindAtSchool(app, school, navigator) { finding = false }
    StaffIndex {
        ThingHead(stringResource(R.string.school_place_school), readout = {
            if (listOf("people", "contacts", "roles").any { school.areas[it] == SchoolAreaAction.CHANGE }) {
                OutlinedButton({
                    web("people/add")
                }, trailingIcon = { InBrowserIcon() }) { Text(stringResource(R.string.school_place_add)) }
            }
        })
        FindField(stringResource(R.string.school_place_find)) { finding = true }
        Doors {
            if ("classes" in school.areas) {
                Door(
                    stringResource(R.string.school_place_classes),
                    PictureKind.School,
                    line = classes.size.takeIf { it > 0 }?.toString(),
                    art =
                        if (classes.isEmpty()) {
                            null
                        } else {
                            { size ->
                                Row(Modifier.wrapContentWidth(unbounded = true), Arrangement.spacedBy(size * 0.06f)) {
                                    for (one in classes.take(2)) {
                                        ClassCircle(one.name, size = size * 0.72f, plainColor = MaterialTheme.colorScheme.surface)
                                    }
                                }
                            }
                        },
                ) { navigator.open(AllClassesPage) }
            }
            PeopleDoor(app, school.id, ListPeopleInput.Kind.STUDENTS, R.string.school_place_students) { web("people/students") }
            if (school.keepsRecords) {
                PeopleDoor(app, school.id, ListPeopleInput.Kind.FAMILIES, R.string.school_place_families) { web("people/families") }
            }
            PeopleDoor(app, school.id, ListPeopleInput.Kind.STAFF, R.string.school_place_staff) { web("people/staff") }
        }
    }
}

/** The first three of a school's students, families or staff, and how many they are. */
@Composable
private fun PeopleDoor(
    app: SchoolsContainer,
    schoolId: String,
    kind: ListPeopleInput.Kind,
    @StringRes title: Int,
    onOpen: () -> Unit,
) {
    val read by remember(schoolId, kind) { app.classes.everybody(schoolId, kind) }.collectShown()
    val everybody = read.value
    val count =
        everybody?.counts?.let {
            when (kind) {
                ListPeopleInput.Kind.STUDENTS -> it.students
                ListPeopleInput.Kind.FAMILIES -> it.families
                else -> it.staff
            }
        }
    val faces = everybody?.people.orEmpty().map { SchoolPerson(it.id, it.name) }
    Door(stringResource(title), line = count?.toString().orEmpty(), art = { FacesPicture(faces, it) }, inBrowser = true, onClick = onOpen)
}

/** Looks like the field it opens. */
@Composable
private fun FindField(
    words: String,
    onOpen: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp)
            .keyboardRing(shape)
            .clip(shape)
            .border(1.dp, colors.outlineVariant, shape)
            .clickable(role = Role.Button, onClick = onOpen)
            .padding(horizontal = 14.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        MarkIcon(ZoonkR.drawable.ic_search, size = 20.dp, tint = colors.onSurfaceVariant)
        Text(words, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
internal fun LibraryIndex(app: SchoolsContainer) {
    val web = rememberOpenSchoolPage()
    val school = LocalPeopleHere.current.school ?: return
    val list =
        if ("classes" in school.areas) {
            app.classes
                .list(school.id)
                .collectShown()
                .value.value
        } else {
            null
        }
    val language = currentLocale().language
    val wanted =
        list
            ?.classes
            .orEmpty()
            .flatMap { it.subjects }
            .filter { it.isMine }
            .map { it.key }
            .toSet()
    val typed = rememberTextFieldState()
    val query = typed.text.toString().trim()
    StaffIndex {
        ThingHead(stringResource(R.string.school_place_library))
        OutlinedTextField(
            typed,
            Modifier.fillMaxWidth(),
            placeholder = { Text(stringResource(R.string.school_place_teaching)) },
            leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_search) },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            onKeyboardAction = { if (query.isNotEmpty()) web("library?find=${Uri.encode(query)}") },
        )
        Doors {
            val subjects = list?.subjects.orEmpty().filter { it.key in wanted }
            if (list != null) {
                for (subject in subjects) {
                    Door(
                        subject.name.readName(language, list.languages),
                        art = { SubjectPicture(subject.key, it, list.languages) },
                        inBrowser = true,
                    ) {
                        web("library/subjects/${Uri.encode(subject.key)}")
                    }
                }
            }
            if (subjects.isEmpty()) {
                Door(
                    stringResource(R.string.school_place_subjects),
                    PictureKind.Library,
                    inBrowser = true,
                ) { web("library") }
            }
            Door(stringResource(R.string.school_place_yours), PictureKind.TheirWork, inBrowser = true) { web("library/yours") }
            Door(stringResource(R.string.school_place_questions), PictureKind.Test, inBrowser = true) { web("library/questions") }
            Door(stringResource(R.string.school_place_training), PictureKind.Training, inBrowser = true) { web("library/training") }
        }
    }
}

@Composable
internal fun ResultsIndex() {
    val web = rememberOpenSchoolPage()
    StaffIndex {
        ThingHead(stringResource(R.string.school_place_results))
        Doors {
            Door(stringResource(R.string.school_place_right), PictureKind.Grades, inBrowser = true) { web("results") }
            Door(stringResource(R.string.school_place_teacher_training), PictureKind.Training, inBrowser = true) { web("results/training") }
        }
    }
}

/** What the school pays for is the web's: a cover where it's all there is, and a card where it isn't. */
@Composable
internal fun Bill(isAlone: Boolean) {
    val web = rememberOpenSchoolPage()
    val title = stringResource(R.string.school_place_bill)
    val open = { web("settings/contract") }
    if (isAlone) {
        SchoolCover(title, PictureKind.Bill) {
            CoverButton(stringResource(R.string.school_place_see_it), inBrowser = true, onClick = open)
        }
    } else {
        Doors { Door(title, PictureKind.Bill, inBrowser = true, onClick = open) }
    }
}
