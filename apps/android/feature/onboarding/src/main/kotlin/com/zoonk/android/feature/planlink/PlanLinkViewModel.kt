package com.zoonk.android.feature.planlink

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PlanLinkStarted
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.course.CourseStartFailure
import com.zoonk.android.feature.onboarding.goalLimitReason
import kotlinx.coroutines.launch
import java.util.UUID

/** Opening a shared plan only reads it; the learner's Start makes their own goal from it. */
internal class PlanLinkViewModel(
    private val store: OnboardingStore,
) : ViewModel() {
    /** This visit to the shared plan: the goal it started opens, or its failure shows, only on it. */
    val visit = Visit()

    /** The learner's own goal from the plan started: its setup opens, or their Plan for one they already had. */
    val started = visit.outcome<PlanLinkStarted>()

    private val startFailure = visit.outcome<CourseStartFailure>()

    var isStarting by mutableStateOf(false)
        private set

    val failure get() = startFailure.value

    /** The sheet where pausing a goal makes room for this plan, and the goal a pause waits on. */
    var roomOpen by mutableStateOf(false)
        private set

    var pausing by mutableStateOf<UUID?>(null)
        private set

    var pauseFailed by mutableStateOf(false)
        private set

    fun openRoom() {
        pauseFailed = false
        roomOpen = true
    }

    fun closeRoom() {
        if (pausing == null) roomOpen = false
    }

    /** The refreshed allowance decides when enough goals are paused to close the sheet. */
    fun makeRoom(
        goalId: UUID,
        pause: suspend (UUID) -> Boolean,
    ) {
        if (pausing != null) return
        pausing = goalId
        pauseFailed = false
        viewModelScope.launch {
            val paused = pause(goalId)
            pausing = null
            pauseFailed = !paused
            // The limit a start met may be gone now; the refreshed allowance and the next start say.
            if (paused) startFailure.clear()
        }
    }

    fun start(
        planId: String,
        language: String,
    ) {
        if (isStarting) return
        isStarting = true
        startFailure.clear()
        val asked = visit.number
        viewModelScope.launch {
            when (val outcome = store.startFromPlanLink(planId, language)) {
                is WriteOutcome.Done -> {
                    started.send(asked, outcome.value)
                }

                is WriteOutcome.Refused -> {
                    startFailure.send(asked, CourseStartFailure.Limit(outcome.refusal.goalLimitReason()))
                }

                WriteOutcome.Failed -> {
                    startFailure.send(asked, CourseStartFailure.Failed)
                }

                WriteOutcome.Obsolete -> {}
            }
            isStarting = false
        }
    }
}
