package com.zoonk.android.data

import com.zoonk.api.models.LearnerSummaryBuddy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BuddyTabMemoryTest {
    private class Saved(
        var value: String? = null,
    ) : BuddyTabMemory.Storage {
        override fun read() = value

        override fun write(value: String?) {
            this.value = value
        }
    }

    private fun signedIn(id: String) =
        SessionState.SignedIn(AuthenticatedSession(id, "token-$id", "local-$id"), account(id), isGuest = false)

    private val otto =
        summary(readAt = 1, nextChangeAt = 2).let {
            it.copy(buddy = it.buddy.copy(kind = LearnerSummaryBuddy.Kind.OTTO, name = "Ott"))
        }

    @Test
    fun `a launch draws the buddy the same learner's tab drew last`() {
        val saved = Saved()
        BuddyTabMemory(saved).follow(signedIn(ANA), LoadState.Loaded(otto))

        val relaunched = BuddyTabMemory(saved)

        assertEquals(otto.buddy, relaunched.shown(SessionState.Restoring))
        assertEquals(otto.buddy, relaunched.shown(signedIn(ANA)))
    }

    @Test
    fun `another account never sees the last learner's buddy`() {
        val saved = Saved()
        val memory = BuddyTabMemory(saved)
        memory.follow(signedIn(ANA), LoadState.Loaded(otto))

        assertNull(memory.shown(signedIn(BIA)))
        memory.follow(signedIn(BIA), LoadState.Loaded(otto))
        assertNull(memory.shown(SessionState.Restoring))
        assertNull(saved.value)
    }

    @Test
    fun `signing out forgets the buddy`() {
        val saved = Saved()
        val memory = BuddyTabMemory(saved)
        memory.follow(signedIn(ANA), LoadState.Loaded(otto))

        memory.follow(SessionState.SignedOut(), LoadState.Idle)

        assertNull(BuddyTabMemory(saved).shown(SessionState.Restoring))
    }
}
