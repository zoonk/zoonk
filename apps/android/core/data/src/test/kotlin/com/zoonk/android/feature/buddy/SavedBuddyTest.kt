package com.zoonk.android.feature.buddy

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.summary
import com.zoonk.api.models.LearnerSummary
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SavedBuddyTest {
    private val preferences =
        ApplicationProvider.getApplicationContext<Context>().getSharedPreferences(SavedBuddy.FILE, Context.MODE_PRIVATE)
    private val session = MutableStateFlow<SessionState>(SessionState.Restoring)
    private val summary = MutableStateFlow<LoadState<LearnerSummary>>(LoadState.Idle)

    private fun open() = SavedBuddy(preferences, session, summary, CoroutineScope(Dispatchers.Unconfined))

    @Test
    fun itIsThereAsTheAppOpensAgainAndGoesWhenItsLearnerSignsOut() {
        open()
        summary.value = LoadState.Loaded(summary(readAt = 0, nextChangeAt = 1))
        summary.value = LoadState.Idle
        val zu = BuddyTraits("zu", "round", "white")

        val reopened = open()
        assertEquals(zu, reopened.traits.value)

        session.value = SessionState.Unavailable
        assertEquals(zu, reopened.traits.value)

        session.value = SessionState.SignedOut()
        assertNull(reopened.traits.value)
        assertNull(open().traits.value)
    }
}
