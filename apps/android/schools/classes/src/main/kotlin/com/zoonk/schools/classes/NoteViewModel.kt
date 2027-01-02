package com.zoonk.schools.classes

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.data.NewNote
import kotlinx.coroutines.launch
import java.util.UUID

/** A note that was just saved, until the chance to take it back has passed. */
internal class SavedNote(
    val personId: String,
    val noteId: String,
)

/** Something that just happened, in two taps from a student's face. */
class NoteViewModel(
    private val store: ClassesStore,
) : ViewModel() {
    val visit = Visit()

    internal var isSaving by mutableStateOf(false)
        private set
    internal var hasFailed by mutableStateOf(false)
        private set
    internal val saved = visit.outcome<SavedNote>()
    internal val stillThere = visit.outcome<SavedNote>()

    private var sent: Pair<NewNote, String>? = null

    /** The same words sent again after a lost answer are the same note, and other words are another. */
    internal fun save(note: NewNote) {
        if (isSaving) return
        val started = visit.number
        val key = sent?.takeIf { it.first == note }?.second ?: UUID.randomUUID().toString()
        sent = note to key
        isSaving = true
        hasFailed = false
        viewModelScope.launch {
            val result = store.saveNote(note, key)
            isSaving = false
            when (result) {
                is MutationResult.Done -> {
                    sent = null
                    saved.send(started, SavedNote(note.personId, result.value))
                }

                is MutationResult.Failed -> {
                    hasFailed = true
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    internal fun open() {
        hasFailed = false
    }

    internal fun takeBack(note: SavedNote) {
        val started = visit.number
        viewModelScope.launch {
            if (store.removeNote(note.personId, note.noteId) is MutationResult.Failed) stillThere.send(started, note)
        }
    }
}
