package com.zoonk.schools.writing

import androidx.annotation.StringRes
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.R
import com.zoonk.schools.data.NewMessage
import com.zoonk.schools.data.SavedKey
import com.zoonk.schools.data.WritingStore
import com.zoonk.schools.data.refusal
import kotlinx.coroutines.launch

/** A message that just left, by the delivery that opens it. */
internal data class JustSent(
    val deliveryId: String,
    /** It went to one family, so it's the start of a talk with them. */
    val isTalk: Boolean,
)

/** A message on its way to families. */
internal class NewMessageViewModel(
    private val store: WritingStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val visit = Visit(onEnd = { failed = null })

    var isSending by mutableStateOf(false)
        private set

    /** Why it didn't leave, in a teacher's words. */
    @get:StringRes
    var failed by mutableStateOf<Int?>(null)
        private set
    val sent = visit.outcome<JustSent>()

    private val tried = SavedKey(handle)

    fun send(
        message: NewMessage,
        isTalk: Boolean,
    ) {
        if (isSending) return
        val started = visit.number
        val key = tried.of(message)
        isSending = true
        failed = null
        viewModelScope.launch {
            val result = store.send(message, key)
            isSending = false
            when (result) {
                is MutationResult.Done -> {
                    tried.forget()
                    sent.send(started, JustSent(result.value, isTalk))
                }

                is MutationResult.Failed -> {
                    if (started == visit.number) failed = result.words()
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    @StringRes
    private fun MutationResult.Failed.words(): Int =
        when (refusal) {
            "classChanged" -> R.string.school_writing_class_changed
            "nobodyToTell" -> R.string.school_writing_nobody
            else -> R.string.school_messages_failed
        }
}
