package com.zoonk.schools.classes

import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage

/** [onOpenTalk] opens a talk by one of its messages. */
fun EntryProviderScope<NavKey>.classesEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onOpenTalk: (deliveryId: String) -> Unit,
) {
    entry<ClassPage> { ClassScreen(it, app, navigator) }
    entry<StudentPage> { StudentScreen(it, app, viewModel { NoteViewModel(app.classes) }, navigator, onOpenTalk) }
}
