package com.zoonk.schools.messages

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.MutationResult
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.data.refusal
import kotlinx.coroutines.launch
import java.util.UUID

/** What somebody is writing in one talk. The words stay until the school has them. */
@OptIn(SavedStateHandleSaveableApi::class)
class TalkViewModel(
    private val store: TalksStore,
    private val deliveryId: UUID,
    handle: SavedStateHandle,
    private val newKey: () -> UUID = UUID::randomUUID,
) : ViewModel() {
    val words = handle.saveable(key = "words", saver = TextFieldState.Saver) { TextFieldState() }

    var isSending by mutableStateOf(false)
        private set
    var problem by mutableStateOf<TalkProblem?>(null)
        private set

    /** The words on their way with their own key: a try the phone never heard back from may have been saved. */
    private var sent: Pair<String, UUID>? = null

    fun send() {
        val said = words.text.toString().trim()
        if (isSending || said.isEmpty()) return
        val key = sent?.takeIf { it.first == said }?.second ?: newKey()
        sent = said to key
        isSending = true
        problem = null
        viewModelScope.launch {
            when (val result = store.write(deliveryId, said, key)) {
                is MutationResult.Done -> {
                    sent = null
                    // They may have gone on writing meanwhile.
                    if (words.text.toString().trim() == said) words.clearText()
                }

                is MutationResult.Failed -> {
                    problem = if (result.refusal == "nobodyToTell") TalkProblem.NobodyToTell else TalkProblem.Failed
                }

                MutationResult.Obsolete -> {}
            }
            isSending = false
        }
    }
}

enum class TalkProblem { Failed, NobodyToTell }
