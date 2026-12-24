package com.zoonk.schools.family

import androidx.compose.foundation.text.input.TextFieldState
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.schools.api.models.AnnounceAbsenceInput
import com.zoonk.schools.data.FamilyStore
import kotlinx.datetime.toKotlinLocalDate
import java.time.LocalDate
import java.util.UUID

/** What a family says from their child's page: that they won't be at school, or a word to a teacher. */
@OptIn(SavedStateHandleSaveableApi::class)
class ChildViewModel(
    private val store: FamilyStore,
    private val childId: UUID,
    handle: SavedStateHandle,
) : ChangeViewModel() {
    val why = handle.saveable(key = "why", saver = TextFieldState.Saver) { TextFieldState() }
    val words = handle.saveable(key = "words", saver = TextFieldState.Saver) { TextFieldState() }

    val saidAway = visit.outcome<Unit>()

    /** The copy the new talk opens by. */
    val written = visit.outcome<UUID>()

    fun sayAway(
        reason: AnnounceAbsenceInput.Reason,
        starts: LocalDate,
        ends: LocalDate,
    ) {
        val absence =
            AnnounceAbsenceInput(
                endsOn = ends.toKotlinLocalDate(),
                personId = childId,
                reason = reason,
                startsOn = starts.toKotlinLocalDate(),
                words = why.text.toString().trim(),
            )
        change("away", absence, saidAway) { store.sayAway(absence, it) }
    }

    fun write(teacherId: UUID) {
        val said = words.text.toString().trim()
        if (said.isEmpty()) return
        change("write", teacherId to said, written) { store.writeToTeacher(childId, teacherId, said, it) }
    }
}
