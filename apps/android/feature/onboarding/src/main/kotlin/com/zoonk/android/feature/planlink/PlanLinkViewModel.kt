package com.zoonk.android.feature.planlink

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.course.CourseStartFailure
import com.zoonk.android.feature.onboarding.goalLimitReason
import kotlinx.coroutines.launch
import java.util.UUID

/** Opening a shared plan only reads it; the learner's Start makes their own goal from it. */
internal class PlanLinkViewModel(
    private val store: OnboardingStore,
    private val switchGoal: suspend (UUID) -> Boolean?,
    private val pause: suspend (UUID) -> Boolean,
) : ViewModel() {
    /** This visit to the shared plan: the goal it started opens, or its failure shows, only on it. */
    val visit = Visit()

    /** The learner's own goal from the plan started: their Plan opens. */
    val started = visit.outcome<Unit>()

    private val startFailure = visit.outcome<CourseStartFailure>()

    var isStarting by mutableStateOf(false)
        private set

    val failure get() = startFailure.value

    /** The sheet where pausing a goal makes room for this plan, and the goal a pause waits on. */
    val sheet =
        visit.opening {
            roomOpen = false
            pausing = null
            pauseFailed = false
        }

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

    /** Pauses [goalId]; once it's paused, the page reads the allowance again and offers the plan's own start. */
    fun makeRoom(goalId: UUID) {
        if (pausing != null) return
        val asked = sheet.number
        pausing = goalId
        pauseFailed = false
        viewModelScope.launch {
            val paused = pause(goalId)
            if (sheet.number != asked) return@launch
            pausing = null
            if (paused) {
                startFailure.clear()
                roomOpen = false
            } else {
                pauseFailed = true
            }
        }
    }

    fun start(
        planId: String,
        title: String? = null,
        copyGoalId: UUID? = null,
    ) {
        if (isStarting) return
        isStarting = true
        startFailure.clear()
        val asked = visit.number
        viewModelScope.launch {
            val outcome =
                if (copyGoalId == null) {
                    store.startFromPlanLink(planId, title)
                } else {
                    when (switchGoal(copyGoalId)) {
                        true -> WriteOutcome.Done(copyGoalId.toString())
                        false -> WriteOutcome.Failed
                        null -> WriteOutcome.Obsolete
                    }
                }
            when (outcome) {
                is WriteOutcome.Done -> {
                    started.send(asked, Unit)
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
