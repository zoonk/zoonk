package com.zoonk.android.feature.collection

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.api.models.Buddy
import kotlinx.coroutines.launch
import java.util.UUID

/** The collection's writes: wearing a pair, opening a pair's block, and reading earlier wins. */
class CollectionViewModel internal constructor(
    private val store: CollectionStore,
    private val openMission: suspend (UUID) -> MutationResult<AppRoute?>,
) : ViewModel() {
    private val visit = Visit()

    /** A pair the learner wore on this visit didn't save; the page says so once. */
    val wearFailed = visit.outcome<Unit>()

    /** A pair's sheet while it shows: its start opens the block or says it couldn't, and closing it ends it. */
    val pairSheet = visit.opening()

    /** Where the open sheet's start leads, once the block opened. */
    val opened = pairSheet.outcome<AppRoute>()

    private val openFailure = pairSheet.outcome<Unit>()

    val openFailed get() = openFailure.value != null

    var isOpening by mutableStateOf(false)
        private set

    var loadingWins by mutableStateOf(false)
        private set

    var winsFailed by mutableStateOf(false)
        private set

    fun wear(glasses: BuddyGlasses) {
        val key = Buddy.Glasses.entries.firstOrNull { it.value == glasses.key } ?: return
        val started = visit.number
        viewModelScope.launch { if (!store.wear(key)) wearFailed.send(started, Unit) }
    }

    /** One at a time, so two opens never race; a block that's done or gone meanwhile reads as one that didn't open. */
    fun openBlock(blockId: UUID) {
        if (isOpening) return
        isOpening = true
        openFailure.clear()
        val started = pairSheet.number
        viewModelScope.launch {
            try {
                when (val result = openMission(blockId)) {
                    is MutationResult.Done -> {
                        val route = result.value
                        if (route == null) {
                            store.collection.refresh()
                            openFailure.send(started, Unit)
                        } else {
                            opened.send(started, route)
                        }
                    }

                    is MutationResult.Failed -> {
                        openFailure.send(started, Unit)
                    }

                    MutationResult.Obsolete -> {}
                }
            } finally {
                isOpening = false
            }
        }
    }

    fun showEarlierWins() {
        if (loadingWins) return
        loadingWins = true
        winsFailed = false
        viewModelScope.launch {
            try {
                winsFailed = !store.showEarlierWins()
            } finally {
                loadingWins = false
            }
        }
    }

    /** The page left the screen (back, another tab, a task over it). */
    fun endVisit() = visit.end()
}
