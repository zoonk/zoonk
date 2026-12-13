package com.zoonk.android.feature.memory

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.Visit
import com.zoonk.api.models.MemoryChangeReference
import kotlinx.coroutines.launch
import java.util.UUID

@OptIn(SavedStateHandleSaveableApi::class)
class MemoryViewModel(
    private val store: MemoryStore,
    handle: SavedStateHandle,
) : ViewModel() {
    /** This visit to the page: a change that fails says so only on it. */
    val visit = Visit()

    class Removal(
        val id: UUID,
        val status: MemoryUndo = MemoryUndo.Offered,
    )

    private val removals = visit.outcome<List<Removal>>()
    val removal get() = removals.value?.lastOrNull()?.takeUnless { it.status == MemoryUndo.Undoing }

    private val saveFailure = visit.outcome<Unit>()

    /** A change didn't save on this visit: it was put back. */
    val saveFailed get() = saveFailure.value != null

    fun setEnabled(enabled: Boolean) = save { store.setEnabled(enabled) }

    private var editedFact by handle.saveable { mutableStateOf<UUID?>(null) }

    private var editSaving by mutableStateOf(false)

    private var editFailed by mutableStateOf(false)

    /** The fact whose edit is open, kept through a reclaimed process; it waits while its save is out and keeps the text when the save fails. */
    val factEdit get() = editedFact?.let { FactEdit(it, editSaving, editFailed) }

    fun openEdit(id: UUID) {
        if (!editSaving) edit(id)
    }

    fun closeEdit() {
        if (!editSaving) edit(null)
    }

    fun saveEdit(statement: String) {
        val id = editedFact?.takeUnless { editSaving } ?: return
        editSaving = true
        editFailed = false
        viewModelScope.launch {
            val saved = store.updateFact(id, statement)
            editSaving = false
            if (saved) edit(null) else editFailed = true
        }
    }

    private fun edit(id: UUID?) {
        editedFact = id
        editFailed = false
    }

    fun deleteFact(id: UUID) {
        val started = visit.number
        save {
            val change = store.deleteFact(id) ?: return@save false
            removals.send(started, removals.value.orEmpty() + Removal(change.previous.id))
            true
        }
    }

    fun finishRemoval(
        offer: Removal,
        undo: Boolean,
    ) {
        if (removal !== offer) return
        val started = visit.number
        val previous = removals.value.orEmpty() - offer
        if (!undo || !offer.status.canUndo) {
            removals.send(started, previous)
            return
        }

        val pending = Removal(offer.id, MemoryUndo.Undoing)
        removals.send(started, previous + pending)
        viewModelScope.launch {
            val status = store.undo(listOf(MemoryChangeReference(null, offer.id))).memoryUndo()
            val updated =
                removals.value.orEmpty().mapNotNull {
                    when {
                        it !== pending -> it
                        status == MemoryUndo.Failed || status == MemoryUndo.Changed -> Removal(offer.id, status)
                        else -> null
                    }
                }
            removals.send(started, updated)
        }
    }

    private fun save(write: suspend () -> Boolean) {
        saveFailure.clear()
        val started = visit.number
        viewModelScope.launch { if (!write()) saveFailure.send(started, Unit) }
    }
}

data class FactEdit(
    val id: UUID,
    val saving: Boolean = false,
    val failed: Boolean = false,
)
