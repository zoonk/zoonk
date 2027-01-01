package com.zoonk.schools.writing

import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.MeetingsPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import com.zoonk.schools.navigation.SentMessagePage
import kotlinx.serialization.Serializable

@Serializable
internal data class AddressPage(
    val school: String,
) : SchoolPage

/** [onTalk] opens what's written to one family. */
fun EntryProviderScope<NavKey>.writingEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onTalk: (deliveryId: String) -> Unit,
) {
    entry<AddressPage> { ChooseFamily(it, app, navigator, onTalk) }
    entry<NewMessagePage> {
        NewMessageScreen(it, app, viewModel { NewMessageViewModel(app.writing, createSavedStateHandle()) }, navigator, onTalk)
    }
    entry<SentMessagePage> { SentMessageScreen(it, app, onTalk, onBack = { navigator.back() }) }
    entry<MeetingsPage> { MeetingsScreen(it, app, viewModel { MeetingsViewModel(app.writing) }, onBack = { navigator.back() }) }
}
