package com.zoonk.schools.writing

import androidx.annotation.StringRes
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OfferMeetingsInput
import com.zoonk.schools.data.WritingStore
import com.zoonk.schools.data.refusal
import kotlinx.coroutines.launch
import java.util.UUID

/** The times a teacher has for families. */
internal class MeetingsViewModel(
    private val store: WritingStore,
) : ViewModel() {
    val visit = Visit()

    /** The sheet that offers times. */
    val offering = visit.opening(onEnd = { failed = null })

    var isOffering by mutableStateOf(false)
        private set

    @get:StringRes
    var failed by mutableStateOf<Int?>(null)
        private set
    val offered = offering.outcome<Unit>()

    /** The time being taken out. */
    var cancelling by mutableStateOf<String?>(null)
        private set
    val notCancelled = visit.outcome<Unit>()

    private var tried: Pair<OfferMeetingsInput, UUID>? = null

    fun offer(times: OfferMeetingsInput) {
        if (isOffering) return
        val started = offering.number
        val key = tried?.takeIf { it.first == times }?.second ?: UUID.randomUUID()
        tried = times to key
        isOffering = true
        failed = null
        viewModelScope.launch {
            val result = store.offer(times, key)
            isOffering = false
            when (result) {
                is MutationResult.Done -> {
                    tried = null
                    offered.send(started, Unit)
                }

                is MutationResult.Failed -> {
                    if (started == offering.number) failed = result.words()
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    fun cancel(slotId: String) {
        if (cancelling != null) return
        val started = visit.number
        cancelling = slotId
        viewModelScope.launch {
            if (store.cancel(slotId) is MutationResult.Failed) notCancelled.send(started, Unit)
            cancelling = null
        }
    }

    @StringRes
    private fun MutationResult.Failed.words(): Int =
        when (refusal) {
            "needsLink" -> R.string.school_meetings_needs_link
            "noTimes" -> R.string.school_meetings_no_times
            else -> R.string.school_note_not_saved
        }
}
