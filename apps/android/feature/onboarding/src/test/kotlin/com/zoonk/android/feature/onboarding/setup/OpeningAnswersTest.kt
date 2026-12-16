package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PathOnboardingAnswerInput
import org.junit.Assert.assertNull
import org.junit.Test

class OpeningAnswersTest {
    @Test
    fun aDateSkippedThisVisitReopensWithoutTheSavedOne() {
        val goal = setupView(listOf("targetDate", "plan"), kind = "exam", targetDate = "2027-05-10").goal
        val skipped = ApiJson.decodeFromString(PathOnboardingAnswerInput.serializer(), """{"question":"targetDate","targetDate":null}""")

        assertNull(openingDate(skipped, goal))
    }
}
