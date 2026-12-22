package com.zoonk.android.feature.brands

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.api.models.BrandRequest
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds

/** One request to a company while it's read, and what the learner does with the answer. */
@OptIn(SavedStateHandleSaveableApi::class)
class AskViewModel(
    private val requestId: String,
    private val store: BrandRequestsStore,
    source: GenerationSource,
    handle: SavedStateHandle,
) : ViewModel() {
    val visit = Visit()

    private val refused = visit.outcome<GoalError>()

    /** Why reading it again didn't start, on this visit. */
    val error get() = refused.value

    /** The box is back with what was sent, to change it. */
    var changing by handle.saveable(key = "changing") { mutableStateOf(false) }
        private set

    var isRestarting by mutableStateOf(false)
        private set

    /** The run ended and its answer still isn't there, so it reads as one that stopped. */
    private var answerMissing by mutableStateOf(false)

    private val follower =
        GenerationFollower(
            GenerationKind.Understanding,
            viewModelScope,
            source,
            readGenerationId = {
                val request = store.requests[requestId]
                request.refresh()
                request.state.value.value
                    ?.generationId
            },
        )

    val run = follower.run

    private var followed: String? = null

    init {
        viewModelScope.launch {
            run
                .map { it.id to it.status }
                .distinctUntilChanged()
                .filter { (_, status) -> status == GenerationRun.Status.Ready }
                .collect { readAnswer() }
        }
    }

    /** Follows the run reading [request], once for each run. */
    fun follow(request: BrandRequest) {
        if (request.status != BrandRequest.Status.READING || request.generationId == followed) return
        followed = request.generationId
        answerMissing = false
        follower.follow(request.generationId)
    }

    /**
     * What [request] came to as this screen knows it. A reading that stopped can be started again, as one the API says failed;
     * a lost connection may still finish. A status this build doesn't know can be read again or changed too.
     */
    fun status(
        request: BrandRequest,
        run: GenerationRun,
    ): BrandRequest.Status {
        val stopped = answerMissing || (run.failure != null && run.failure != GenerationFailure.Connection)
        return when (request.status) {
            BrandRequest.Status.READING -> if (stopped) BrandRequest.Status.FAILED else BrandRequest.Status.READING
            BrandRequest.Status.UNKNOWN_DEFAULT_OPEN_API -> BrandRequest.Status.FAILED
            else -> request.status
        }
    }

    fun reconnect() = follower.retry()

    fun change(changes: Boolean) {
        refused.clear()
        changing = changes
    }

    fun readAgain() {
        if (isRestarting) return
        isRestarting = true
        refused.clear()
        val started = visit.number
        viewModelScope.launch {
            val outcome = store.readAgain(requestId)
            isRestarting = false
            when (outcome) {
                is WriteOutcome.Done -> {
                    followed = null
                    follow(outcome.value)
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    refused.send(started, outcome.startError())
                }
            }
        }
    }

    /** A run can end a moment before its answer is saved. */
    private suspend fun readAnswer() {
        val request = store.requests[requestId]
        repeat(ANSWER_READS) { read ->
            request.refresh()
            val status =
                request.state.value.value
                    ?.status
            if (status != null && status != BrandRequest.Status.READING) return
            delay((read + 1).seconds)
        }
        answerMissing = true
    }

    private companion object {
        const val ANSWER_READS = 5
    }
}
