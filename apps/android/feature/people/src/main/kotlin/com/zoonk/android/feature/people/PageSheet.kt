package com.zoonk.android.feature.people

import com.zoonk.android.navigation.PersonTab
import kotlinx.serialization.Serializable
import java.util.UUID

/** What's open over one's own page. Something new has its id from the start, so a save sent twice adds it once. */
@Serializable
internal sealed interface PageSheet {
    @Serializable
    data object Cv : PageSheet

    @Serializable
    data object Details : PageSheet

    @Serializable
    data class Order(
        val tab: PersonTab,
    ) : PageSheet

    @Serializable
    data object Photo : PageSheet

    @Serializable
    data object Publish : PageSheet

    /** The publish sheet's switches, on a page that's public already. */
    @Serializable
    data object Seen : PageSheet

    @Serializable
    data object Share : PageSheet

    /** An address of their own, and what it takes. */
    @Serializable
    data object Address : PageSheet

    @Serializable
    data object MakePrivate : PageSheet

    @Serializable
    data class Role(
        val id: String,
        val isNew: Boolean,
        val isSchool: Boolean = false,
    ) : PageSheet

    @Serializable
    data class Project(
        val id: String,
        val isNew: Boolean,
    ) : PageSheet

    @Serializable
    data class Skill(
        val id: String,
        val isNew: Boolean,
    ) : PageSheet

    @Serializable
    data object AddInterest : PageSheet

    @Serializable
    data class Interest(
        val id: String,
    ) : PageSheet

    companion object {
        fun newId(): String = UUID.randomUUID().toString()
    }
}
