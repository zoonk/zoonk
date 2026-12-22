package com.zoonk.android.feature.buddy

import android.content.SharedPreferences
import androidx.core.content.edit
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.value
import com.zoonk.api.models.LearnerSummary
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** What a buddy is drawn from, by the API's keys. */
data class BuddyTraits(
    val kind: String,
    val glasses: String,
    val belt: String,
)

/**
 * The buddy the app drew last, kept on this device for a screen that shows before anything loads, as Apple's
 * `BuddyTabMemory`. It goes when its learner signs out or another one signs in.
 */
class SavedBuddy(
    private val preferences: SharedPreferences,
    session: StateFlow<SessionState>,
    summary: StateFlow<LoadState<LearnerSummary>>,
    scope: CoroutineScope,
) {
    private val saved = MutableStateFlow(read())

    /** Null before a learner's buddy was drawn on this device. */
    val traits: StateFlow<BuddyTraits?> = saved.asStateFlow()

    init {
        scope.launch {
            session.collect { state ->
                val isAnotherLearner = state is SessionState.SignedIn && state.session.accountId != preferences.getString(ACCOUNT, null)
                if (state is SessionState.SignedOut || isAnotherLearner) forget()
            }
        }
        scope.launch { summary.map { it.value }.filterNotNull().collect(::keep) }
    }

    private fun keep(summary: LearnerSummary) {
        val traits = summary.buddy.let { BuddyTraits(it.kind.value, it.glasses.value, it.beltColor.value) }
        val account = summary.identity.userId.toString()
        if (traits == saved.value && account == preferences.getString(ACCOUNT, null)) return
        preferences.edit {
            putString(ACCOUNT, account)
            putString(KIND, traits.kind)
            putString(GLASSES, traits.glasses)
            putString(BELT, traits.belt)
        }
        saved.value = traits
    }

    private fun forget() {
        if (saved.value == null) return
        preferences.edit { clear() }
        saved.value = null
    }

    private fun read(): BuddyTraits? {
        val kind = preferences.getString(KIND, null) ?: return null
        val glasses = preferences.getString(GLASSES, null) ?: return null
        val belt = preferences.getString(BELT, null) ?: return null
        return BuddyTraits(kind, glasses, belt)
    }

    companion object {
        const val FILE = "buddy"
        private const val ACCOUNT = "account"
        private const val KIND = "kind"
        private const val GLASSES = "glasses"
        private const val BELT = "belt"
    }
}
