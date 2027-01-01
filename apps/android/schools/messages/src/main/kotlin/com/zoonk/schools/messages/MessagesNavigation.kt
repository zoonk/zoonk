package com.zoonk.schools.messages

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import com.zoonk.schools.ui.LocalPeopleHere
import kotlinx.serialization.Serializable
import java.util.UUID

/** One talk, by any message of it. */
@Serializable
data class TalkPage(
    val deliveryId: String,
) : SchoolPage

/** [asked] draws a question of the school's inside a talk, which only a family is asked. */
fun EntryProviderScope<NavKey>.messagesEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    asked: AskedInTalk,
) {
    entry<TalkPage> { page ->
        val schools =
            LocalPeopleHere.current.current
                ?.who
                ?.schools
                .orEmpty()
        TalkScreen(
            app,
            UUID.fromString(page.deliveryId),
            schools,
            onBack = { navigator.back() },
            onOpen = { navigator.open(TalkPage(it)) },
            asked = asked,
        )
    }
}
