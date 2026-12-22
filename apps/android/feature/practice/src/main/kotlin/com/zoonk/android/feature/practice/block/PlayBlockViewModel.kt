package com.zoonk.android.feature.practice.block

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.activities.play.PlayWork
import com.zoonk.api.models.PlayedSet
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/** A block that is one set on the learner's instrument: what this device kept of it, and its finish. */
internal class PlayBlockViewModel(
    private val key: BlockKey,
    private val store: QuestionBlockStore,
    private val draft: DraftHandle<PlayWork>,
) : ViewModel() {
    sealed interface Finish {
        data object Waiting : Finish

        data object Saving : Finish

        data object Failed : Finish

        data class Done(
            val completion: StudyBlockCompletion,
        ) : Finish
    }

    class Opening(
        val kept: PlayWork?,
    )

    private val open = MutableStateFlow<Opening?>(null)

    /** Null until the device's draft is read. */
    val opening: StateFlow<Opening?> = open.asStateFlow()

    private val finishing = MutableStateFlow<Finish>(Finish.Waiting)
    val finish: StateFlow<Finish> = finishing.asStateFlow()

    init {
        viewModelScope.launch { open.value = Opening(draft.value.first()) }
    }

    private var hasFinished = false

    /** A finished set stays the kept one while it's played again, until the new one is finished too. */
    fun keep(
        work: PlayWork,
        isFinished: Boolean,
    ) {
        hasFinished = hasFinished || isFinished
        if (isFinished || !hasFinished) draft.saveDebounced(work)
    }

    fun flush() {
        viewModelScope.launch { draft.flush() }
    }

    fun startAgain() {
        finishing.value = Finish.Waiting
    }

    fun finish(played: PlayedSet) {
        if (finishing.value == Finish.Saving || finishing.value is Finish.Done) return
        finishing.value = Finish.Saving
        viewModelScope.launch {
            finishing.value =
                when (val result = store.finish(key, draft, played = played)) {
                    is MutationResult.Done -> Finish.Done(result.value)
                    is MutationResult.Failed -> Finish.Failed
                    MutationResult.Obsolete -> Finish.Waiting
                }
        }
    }
}
