package com.zoonk.schools.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.data.HowItWent
import com.zoonk.schools.data.TodayStore
import kotlinx.coroutines.launch

/** What a teacher says of the class that's ending. */
internal class HowItWentViewModel(
    private val store: TodayStore,
) : ViewModel() {
    val visit = Visit(onEnd = { hasFailed = false })

    var isSaving by mutableStateOf(false)
        private set
    var hasFailed by mutableStateOf(false)
        private set
    val saved = visit.outcome<Unit>()

    /** Said twice it's the same thing, so nothing is lost by sending it again. */
    fun save(
        meeting: ListTodayOutputMeetingsInner,
        how: HowItWent,
        note: String,
    ) {
        if (isSaving) return
        val started = visit.number
        isSaving = true
        hasFailed = false
        viewModelScope.launch {
            val result = store.sayHowItWent(meeting, how, note)
            isSaving = false
            hasFailed = result is MutationResult.Failed && started == visit.number
            if (result is MutationResult.Done) saved.send(started, Unit)
        }
    }
}
