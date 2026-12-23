package com.zoonk.android.feature.onboarding

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.data.unknownAnswer
import com.zoonk.android.feature.maps.UnreachableBaseMaps
import com.zoonk.android.feature.missions.MissionMoments
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingAnswerInput
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/** A setup question newer than the build has no screen here, and one with nothing on it would hold the learner there for good. */
class SetupUnknownStepsTest {
    private val server = MockWebServer()
    private lateinit var api: LiveOnboardingApi
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val goalId = "7d3c1c1e-5b0a-4d43-9f55-0c9a3c1c2f10"

    @Before
    fun start() {
        server.startOnLoopback()
        api = LiveOnboardingApi(ApiClients(server.url("/v1/"), apiHttpClient()), UnreachableBaseMaps, MissionMoments())
    }

    @After
    fun stop() = server.close()

    @Test
    fun aSetupNeverStopsAtAQuestionThisBuildHasNoScreenFor() =
        runTest {
            val answers =
                listOf(
                    unknownAnswer("PathOnboarding.steps"),
                    unknownAnswer("PathOnboarding.required"),
                    unknownAnswer("PathOnboarding.decidesWhatFollows"),
                )

            for (answer in answers) {
                val read = answered(answer) { api.onboarding(ana, goalId) }
                val saved =
                    answered(answer) { api.answer(ana, goalId, PathOnboardingAnswerInputs.skip) }

                for (setup in listOf(read, saved)) {
                    assertEquals(emptyList<Any>(), setup.steps + setup.required + setup.decidesWhatFollows)
                }
            }
        }

    private suspend fun answered(
        answer: JsonElement,
        ask: suspend () -> PathOnboarding,
    ): PathOnboarding {
        server.enqueue(
            MockResponse
                .Builder()
                .addHeader("Content-Type", "application/json")
                .body(answer.toString())
                .build(),
        )
        return ask()
    }

    private object PathOnboardingAnswerInputs {
        val skip: PathOnboardingAnswerInput =
            com.zoonk.api.ApiJson.decodeFromString(
                PathOnboardingAnswerInput.serializer(),
                """{"question":"skipProfile","forever":false}""",
            )
    }
}
