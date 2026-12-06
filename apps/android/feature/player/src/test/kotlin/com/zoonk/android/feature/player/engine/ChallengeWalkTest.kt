package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.challengeContent
import org.junit.Assert.assertEquals
import org.junit.Test

class ChallengeWalkTest {
    private val content = challengeContent()

    @Test
    fun metersMoveWithEachDecisionAndStayWithinTheirRange() {
        val walk = walkChallenge(content, listOf("ask")) as ChallengeWalk.Ended

        val meter = challengeMeters(content, walk.moves).single()

        assertEquals(100L, meter.value)
        assertEquals(30L, meter.change)
    }

    @Test
    fun theDebriefOffersPracticeForTheSkillMostNotesSaidToImprove() {
        val walk = walkChallenge(content, listOf("quote")) as ChallengeWalk.Ended

        val debrief = challengeDebrief(content, walk.moves)

        assertEquals("listen", debrief.practice?.id)
        assertEquals(listOf("Listen before quoting rules."), debrief.improve.map { it.text })
        assertEquals(false, gradeChallengePath(content, listOf("quote"))?.isCorrect)
    }
}
