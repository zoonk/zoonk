package com.zoonk.android.feature.collection

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.VisitOutcome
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

    /** Where the next row's start leads, once its block opened. */
    val nextOpened = visit.outcome<AppRoute>()

    private val nextOpenFailure = visit.outcome<Unit>()

    val nextOpenFailed get() = nextOpenFailure.value != null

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

    /** The open sheet's start. */
    fun openBlock(blockId: UUID) = open(blockId, pairSheet.number, opened, openFailure)

    /** The next row's start, the same door as its sheet's. */
    fun openNextBlock(blockId: UUID) = open(blockId, visit.number, nextOpened, nextOpenFailure)

    /** One at a time, so two opens never race; a block that's done or gone meanwhile reads as one that didn't open. */
    private fun open(
        blockId: UUID,
        started: Int,
        onOpened: VisitOutcome<AppRoute>,
        onFailed: VisitOutcome<Unit>,
    ) {
        if (isOpening) return
        isOpening = true
        onFailed.clear()
        viewModelScope.launch {
            try {
                when (val result = openMission(blockId)) {
                    is MutationResult.Done -> {
                        val route = result.value
                        if (route == null) {
                            store.collection.refresh()
                            onFailed.send(started, Unit)
                        } else {
                            onOpened.send(started, route)
                        }
                    }

                    is MutationResult.Failed -> {
                        onFailed.send(started, Unit)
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
