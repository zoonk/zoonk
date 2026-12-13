package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.sendAttempt
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import kotlinx.coroutines.launch

/**
 * For a goal box outside the start screen: the learner's tap sends the words, and the saved draft
 * opens the start screen, which only reads it.
 */
class GoalSenderViewModel(
    private val store: OnboardingStore,
    private val analytics: EventTracker = EventTracker {},
) : ViewModel() {
    /** This visit to the goal box: the draft it sent opens, or its failure shows, only on it. */
    val visit = Visit()

    /** The draft the words were saved as, for the start screen to open. */
    val sent = visit.outcome<String>()

    private val failure = visit.outcome<GoalError>()

    /** Start, opened with the box's words to hold a paste as material. */
    val opensStart = visit.outcome<StartWith>()

    var attemptId by mutableStateOf<String?>(null)
        private set

    var isSending by mutableStateOf(false)
        private set

    val error get() = failure.value

    /**
     * A long paste or a lone link isn't cut to the box's words: Start, where material is added, opens with the words and
     * holds it. Anything else stays words here.
     */
    fun pasteToStart(
        material: PastedMaterial,
        words: String,
    ): Boolean {
        if (material == PastedMaterial.Inline || isSending) return false
        store.handOver(material)
        opensStart.send(visit.number, StartWith(words.trim().ifEmpty { null }))
        return true
    }

    fun send(
        goal: String,
        language: String,
    ) {
        if (isSending) return
        isSending = true
        val attempt = AnalyticsEvent.GoalTyped(hasAttachment = false)
        attemptId = attempt.attemptId
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val outcome = store.sendAttempt(attempt, analytics, goal, language)) {
                is WriteOutcome.Done -> {
                    sent.send(started, outcome.value.id.toString())
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    failure.send(started, outcome.startError())
                }
            }
            isSending = false
        }
    }
}

/** The words Start opens with, for a paste it holds as material. */
data class StartWith(
    val goal: String?,
)

/**
 * What a goal box outside the start screen does once [sender] has read its [words]: they're the draft's now, so the
 * box empties and goal setup opens on that draft, already reading them. It holds the box's visit, so it sits where the
 * page stays composed for as long as the read can answer, never in content the send itself can swap out (a visitor's
 * send signs a guest in, which takes Today's welcome away).
 */
@Composable
fun SentGoalOpens(
    sender: GoalSenderViewModel,
    words: TextFieldState,
    navigator: AppNavigator,
) {
    VisitOf(sender.visit)
    ActOn(sender.sent) { draftId ->
        words.clearText()
        navigator.open(AppRoute.StartGoal(draftId = draftId))
    }
    // Start holds the words now, with the paste.
    ActOn(sender.opensStart) {
        words.clearText()
        navigator.open(AppRoute.StartGoal(goal = it.goal))
    }
    if (sender.isSending) TrackVisibleWait("understanding", "curriculum", attemptId = sender.attemptId)
}
