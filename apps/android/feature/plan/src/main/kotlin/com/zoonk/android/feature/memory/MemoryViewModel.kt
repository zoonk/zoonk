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
import kotlinx.coroutines.launch
import java.util.UUID

@OptIn(SavedStateHandleSaveableApi::class)
class MemoryViewModel(
    private val store: MemoryStore,
    handle: SavedStateHandle,
) : ViewModel() {
    /** This visit to the page: a change that fails says so only on it. */
    val visit = Visit()

    /** The last deletion, offered for Undo. */
    var lastChange by mutableStateOf<MemoryChangeShown?>(null)
        private set

    var lastUndo by mutableStateOf(MemoryUndo.Offered)
        private set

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

    fun deleteFact(id: UUID) =
        save {
            val change = store.deleteFact(id) ?: return@save false
            lastChange =
                MemoryChangeShown(
                    factId = null,
                    statement = null,
                    previousFactId = change.previous.id,
                    previousStatement = change.previous.statement,
                )
            lastUndo = MemoryUndo.Offered
            true
        }

    fun undo() {
        val change = lastChange ?: return
        if (!lastUndo.canUndo) return
        lastUndo = MemoryUndo.Undoing
        viewModelScope.launch {
            val undo = store.undo(listOf(change.reference)).memoryUndo()
            if (lastChange == change) lastUndo = undo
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
