package com.zoonk.android.feature.buddy

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.tutor.BuddyConversationList
import com.zoonk.android.feature.tutor.TutorStore
import com.zoonk.android.feature.tutor.TutorThread
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.api.models.Buddy
import kotlinx.coroutines.launch

class BuddyViewModel internal constructor(
    private val profile: LearningProfileStore,
    private val tutor: TutorStore,
    private val saved: SavedStateHandle,
) : ViewModel() {
    var isSaving by mutableStateOf(false)
        private set

    /** The conversation the page shows, kept while it's left open and through Android closing the app. */
    private var open by mutableStateOf(
        saved.get<String>(OPEN_GOAL)?.let { goal ->
            saved.get<String>(OPEN_ID)?.let { OpenConversation(goal, it) }
        },
    )

    /** The open conversation of [goalId]'s, or none while it's still to be chosen, as after a switch to another goal. */
    fun openConversation(goalId: String): String? = open?.takeIf { it.goalId == goalId }?.id

    internal fun isUnreadable(
        goalId: String,
        linkedId: String?,
        thread: LoadState<TutorThread>?,
    ): Boolean =
        thread?.value?.deleted == true ||
            thread == LoadState.Failed(ApiError.NotFound) ||
            (linkedId != null && linkedId == openConversation(goalId) && thread?.value == TutorThread.Empty)

    /**
     * A link or search opens its conversation once, as the tab keeps its route. Otherwise a visit with
     * none open opens the [list]'s current one once it's read, or a new one when there's none today.
     */
    fun choose(
        goalId: String,
        route: AppRoute.Buddy,
        list: BuddyConversationList?,
    ) {
        if (saved.get<Boolean>(ROUTE_TAKEN) != true) {
            saved[ROUTE_TAKEN] = true
            val ask = route.ask
            val linked = route.conversationId
            when {
                ask != null -> return startNew(goalId, ask)
                route.startsNew -> return startNew(goalId)
                linked != null -> return show(goalId, linked)
            }
        }
        if (openConversation(goalId) != null || list == null) return
        val current = list.currentId
        if (current != null) show(goalId, current) else startNew(goalId)
    }

    /**
     * [conversationId] has no readable thread:
     * the page opens what a visit opens instead, once the [list] is read.
     */
    fun unreadable(
        goalId: String,
        conversationId: String,
        list: BuddyConversationList?,
    ) {
        if (openConversation(goalId) != conversationId) return
        if (list?.currentId == conversationId) return startNew(goalId)
        deletion.end()
        open = null
        saved.remove<String>(OPEN_GOAL)
        saved.remove<String>(OPEN_ID)
        choose(goalId, AppRoute.Buddy(), list)
    }

    fun show(
        goalId: String,
        conversationId: String,
    ) {
        if (openConversation(goalId) != conversationId) deletion.end()
        open = OpenConversation(goalId, conversationId)
        saved[OPEN_GOAL] = goalId
        saved[OPEN_ID] = conversationId
    }

    /** A new conversation; [ask] waits in its composer. */
    fun startNew(
        goalId: String,
        ask: String? = null,
    ) {
        val id = tutor.newConversation(goalId)
        if (ask != null) {
            saved[ASK_FOR] = id
            saved[ASK] = ask
        }
        show(goalId, id)
    }

    /** The next page of conversations is being read, or couldn't be. */
    var loadingMore by mutableStateOf(false)
        private set

    var moreFailed by mutableStateOf(false)
        private set

    fun showMore(goalId: String) {
        if (loadingMore) return
        loadingMore = true
        moreFailed = false
        viewModelScope.launch {
            try {
                moreFailed = !tutor.showMoreConversations(goalId)
            } finally {
                loadingMore = false
            }
        }
    }

    /** Search's question for [conversationId], given once: it waits in that conversation's composer. */
    fun takeAsk(conversationId: String): String? {
        if (saved.get<String>(ASK_FOR) != conversationId) return null
        saved.remove<String>(ASK_FOR)
        return saved.remove<String>(ASK)
    }

    /** An answer that comes back after the learner left the page, or moved to another goal, belongs to no sheet. */
    private val visit = Visit()

    enum class Deletion { Confirming, Saving, Failed }

    private val deletion = visit.opening()
    val confirmation = deletion.outcome<Deletion>()

    fun confirmDeletion(
        goalId: String,
        id: String,
    ) {
        if (id == openConversation(goalId) && confirmation.value == null) confirmation.send(deletion.number, Deletion.Confirming)
    }

    fun deleteConversation(
        goalId: String,
        id: String,
    ) {
        val state = confirmation.value ?: return
        if (state == Deletion.Saving || id != openConversation(goalId)) return
        val started = deletion.number
        confirmation.send(started, Deletion.Saving)
        viewModelScope.launch {
            val result = tutor.deleteConversation(goalId, id)
            if (started != deletion.number) return@launch
            when (result) {
                is MutationResult.Done -> startNew(goalId)
                is MutationResult.Failed -> confirmation.send(started, Deletion.Failed)
                MutationResult.Obsolete -> confirmation.clear()
            }
        }
    }

    /** The name editor while it shows: its save closes it or says it didn't, and closing it ends it. */
    val editor = visit.opening()

    /** The editor's change saved, so it closes. */
    val editorSaved = editor.outcome<Unit>()

    private val editorFailure = editor.outcome<Unit>()

    /** The open editor's change didn't save. */
    val editorSaveFailed get() = editorFailure.value != null

    /** The editor's save: its success and its failure go to the editor that asked, while it's still open. */
    fun saveEdit(
        kind: BuddyKind,
        glasses: BuddyGlasses,
        name: String?,
    ) {
        if (isSaving) return
        isSaving = true
        editorFailure.clear()
        val started = editor.number
        viewModelScope.launch {
            val done =
                profile.setBuddy(
                    Buddy.Kind.entries.first { it.value == kind.key },
                    Buddy.Glasses.entries.first { it.value == glasses.key },
                    name?.trim()?.ifEmpty { null },
                )
            isSaving = false
            (if (done) editorSaved else editorFailure).send(started, Unit)
        }
    }

    /** The page left the screen (a lesson over it, another tab) or moved to another goal. */
    fun endVisit() = visit.end()

    private data class OpenConversation(
        val goalId: String,
        val id: String,
    )

    private companion object {
        const val OPEN_GOAL = "openGoal"
        const val OPEN_ID = "openConversation"
        const val ROUTE_TAKEN = "routeTaken"
        const val ASK_FOR = "askFor"
        const val ASK = "ask"
    }
}
