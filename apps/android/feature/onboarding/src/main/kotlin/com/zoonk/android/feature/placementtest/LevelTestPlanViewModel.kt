package com.zoonk.android.feature.placementtest

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.focustest.Pressed
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.attemptId
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * A language course's level test, in onboarding and from its plan (main's `useLanguagePlanTest`): the learner starts
 * the test, and the test opened keeps its attempt across a recreation. Opening it only reads; starting, answering and
 * finishing are POSTs from the learner's taps. A level's test-out opens on its own screen.
 */
internal class LevelTestPlanViewModel(
    private val goalId: String,
    private val store: OnboardingStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val visit = Visit()

    /** When this visit began, for the first question's analytics. */
    val sitting = TestVisit()

    private val failure = visit.outcome<Unit>()
    private val askedStart = AskedStart(visit)

    private var savedAttempt by handle.saved { "" }

    /** The level test the learner opened, which its steps read. */
    var attemptId by mutableStateOf(savedAttempt.toUuid())
        private set

    var pressed by mutableStateOf<Pressed?>(null)
        private set

    val failed get() = failure.value != null

    val busy get() = pressed != null

    /** The accepted start: it opens the test, or answers with the one already open. */
    fun start() =
        save(Pressed.Main) {
            sitting.started()
            when (val started = store.startLevelTest(goalId)) {
                is WriteOutcome.Done -> started.value.attemptId?.let(::openAttempt) != null
                WriteOutcome.Obsolete -> true
                else -> false
            }
        }

    /** A learner who asked for the test on the level question goes straight in. */
    fun startAsked() {
        if (askedStart.take(busy)) start()
    }

    /** Goes on with the test read without an attempt, which onboarding opened earlier. */
    fun resume(id: UUID) {
        if (attemptId == null) openAttempt(id)
    }

    private fun openAttempt(id: UUID) {
        attemptId = id
        savedAttempt = id.toString()
    }

    /** [action] gets the visit it was asked on, and says whether it saved. */
    private fun save(
        button: Pressed,
        action: suspend (asked: Int) -> Boolean,
    ) {
        if (busy) return
        pressed = button
        failure.clear()
        val asked = visit.number
        viewModelScope.launch {
            if (!action(asked)) failure.send(asked, Unit)
            pressed = null
        }
    }
}

private fun String.toUuid(): UUID? = takeIf(String::isNotEmpty)?.let(UUID::fromString)
