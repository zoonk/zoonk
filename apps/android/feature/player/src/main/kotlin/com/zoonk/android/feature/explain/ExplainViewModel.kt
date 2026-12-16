package com.zoonk.android.feature.explain

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.ShownFailure
import com.zoonk.api.models.Explanation
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

/**
 * A quick explanation's writing, for the learner who opened it: its run is followed while it's
 * written, and only a tap writes it again.
 */
class ExplainViewModel(
    private val goalId: String,
    private val store: ExplainStore,
    private val cache: AppCache,
    private val sessions: SessionSource,
    private val generations: (AuthenticatedSession?) -> GenerationSource,
) : ViewModel() {
    private var owner: AuthenticatedSession? = null
    private var followed: String? = null

    private val follower =
        GenerationFollower(
            kind = GenerationKind.Explanation,
            scope = viewModelScope,
            source =
                object : GenerationSource {
                    override fun events(id: String) = generations(owner).events(id)

                    override suspend fun status(id: String) = generations(owner).status(id)
                },
            restart = { writeAgain() },
        )

    val run: StateFlow<GenerationRun> = follower.run

    /** Follows the run writing [explanation] while it has no lesson; another session starts over. */
    fun show(explanation: Explanation) {
        val session = sessions.current

        if (session != owner) {
            follower.stop()
            owner = session
            followed = null
        }

        if (explanation.lesson != null) return

        val generationId = explanation.generationId
        if (generationId != null && generationId != followed) {
            followed = generationId
            follower.follow(generationId)
        }
    }

    fun retry() = follower.retry()

    /** Main's slow wait: asked again, it says the explanation is still coming; a write that failed asks again. */
    enum class SlowRetry { Idle, Asking, Asked }

    /** Owned here, so a recreation while it asks still follows the new run and says so. */
    var slowRetry by mutableStateOf(SlowRetry.Idle)
        private set

    /** Main's "Try again" on a slow wait: writes [explanation] again while it's still being prepared, and follows the new run. */
    fun retrySlow(explanation: Explanation) {
        if (slowRetry != SlowRetry.Idle) return
        if (explanation.status != Explanation.Status.PREPARING) {
            slowRetry = SlowRetry.Asked
            return
        }
        slowRetry = SlowRetry.Asking
        viewModelScope.launch {
            val generationId =
                try {
                    writeAgain()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    slowRetry = SlowRetry.Idle
                    return@launch
                }
            followed = generationId
            follower.follow(generationId)
            slowRetry = SlowRetry.Asked
        }
    }

    private suspend fun writeAgain(): String {
        val session = owner
        val result =
            cache.request(shows = ShownFailure.PreparationNotStarted) { current ->
                if (current ==
                    session
                ) {
                    store.api.writeAgain(current, goalId)
                } else {
                    null
                }
            }
        return (result as? MutationResult.Done)?.value ?: error("The explanation couldn't be written again")
    }
}
