package com.zoonk.schools.family

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.VisitOutcome
import com.zoonk.schools.data.refusal
import kotlinx.coroutines.launch
import java.util.UUID

/** Which change wasn't saved and why: the school's one word for it, or null when nobody answered. */
data class ChangeProblem(
    val change: String,
    val reason: String?,
)

/**
 * One change at a time from a page or its sheet, and how it ended. A change sent again as it was keeps its key, so one the phone
 * never heard back from isn't made twice.
 */
abstract class ChangeViewModel(
    private val newKey: () -> UUID = UUID::randomUUID,
) : ViewModel() {
    /** What's being saved, by the name its button gave it. */
    var busy by mutableStateOf<String?>(null)
        private set
    var problem by mutableStateOf<ChangeProblem?>(null)
        private set
    val visit = Visit()

    private var sent: Pair<Any, UUID>? = null

    fun forgetProblem() {
        problem = null
    }

    /** [what] is all of the change, and [done] hears of it once it's saved. */
    protected fun <T : Any> change(
        name: String,
        what: Any,
        done: VisitOutcome<T>? = null,
        write: suspend (key: UUID) -> MutationResult<T>,
    ) {
        if (busy != null) return
        val started = visit.number
        val key = sent?.takeIf { it.first == what }?.second ?: newKey()
        sent = what to key
        busy = name
        problem = null
        viewModelScope.launch {
            when (val result = write(key)) {
                is MutationResult.Done -> {
                    sent = null
                    done?.send(started, result.value)
                }

                is MutationResult.Failed -> {
                    problem = ChangeProblem(name, result.refusal)
                }

                MutationResult.Obsolete -> {}
            }
            busy = null
        }
    }
}
