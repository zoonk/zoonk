package com.zoonk.schools.classes

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.api.models.MoveLanguageStudentInput
import com.zoonk.schools.api.models.SetWeeklyMinutesInput
import com.zoonk.schools.data.ClassesStore
import kotlinx.coroutines.launch
import java.util.UUID

internal class LanguageChanges(
    private val store: ClassesStore,
) : ViewModel() {
    val visit = Visit(onEnd = { failed = false })
    val changed = visit.outcome<Unit>()
    var undo by mutableStateOf<MoveLanguageStudentInput?>(null)
        private set
    var saving by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set
    private var attempt: Pair<Any, UUID>? = null

    fun ask(input: SetWeeklyMinutesInput) = change(input) { store.setMinutes(input, it) }

    fun move(
        input: MoveLanguageStudentInput,
        back: Boolean = false,
    ) = change(input) { key ->
        val answer = store.moveStudent(input, key)
        if (answer is MutationResult.Done) {
            undo = if (back) null else input.copy(chapterId = answer.value.before)
        }
        answer
    }

    private fun change(
        input: Any,
        send: suspend (UUID) -> MutationResult<*>,
    ) {
        if (saving) return
        val started = visit.number
        val key = attempt?.takeIf { it.first == input }?.second ?: UUID.randomUUID()
        attempt = input to key
        saving = true
        failed = false
        viewModelScope.launch {
            val answer = send(key)
            saving = false
            when (answer) {
                is MutationResult.Done -> {
                    attempt = null
                    changed.send(started, Unit)
                }

                is MutationResult.Failed -> {
                    failed = started == visit.number
                }

                MutationResult.Obsolete -> {}
            }
        }
    }
}
