package com.zoonk.android.feature.onboarding.setup

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.preparingTestOf
import com.zoonk.api.models.CreateUploadRequest
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.LanguageLevelTestGeneration
import com.zoonk.api.models.LanguageLevelTestReady
import com.zoonk.api.models.LanguageLevelTestReadyNext
import com.zoonk.api.models.LanguageLevelTestReadyNextConfirmation
import com.zoonk.api.models.LanguageLevelTestReadyNextQuestion
import com.zoonk.api.models.Source
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class SetupUnknownValuesTest {
    private fun store(api: OnboardingApi): OnboardingStore {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Unconfined))
        return OnboardingStore(api, cache, session) { SignInResult.SignedIn }
    }

    @Test
    fun aLevelTestsQuestionIsAskedWhateverItsLevel() {
        fun phase(next: LanguageLevelTestReadyNext): LevelTestPhase {
            val ready = knownValue<LanguageLevelTestReady>("LanguageLevelTestReady.next").copy(next = next)
            return levelTestPhase(LoadState.Loaded(LanguageLevelTest.LanguageLevelTestReadyValue(ready)), stopped = false)
        }

        fun asked(question: LanguageLevelTestReadyNextQuestion) =
            phase(LanguageLevelTestReadyNext.LanguageLevelTestReadyNextQuestionValue(question))

        fun confirmed(question: LanguageLevelTestReadyNextConfirmation) =
            phase(LanguageLevelTestReadyNext.LanguageLevelTestReadyNextConfirmationValue(question))

        assertTrue(asked(unknownValue("LanguageLevelTestReadyNextQuestion.question.level")) is LevelTestPhase.Question)
        assertTrue(confirmed(unknownValue("LanguageLevelTestReadyNextConfirmation.question.level")) is LevelTestPhase.Question)
    }

    @Test
    fun aStartAnsweredInANewWayWaitsForTheQuestionsInsteadOfFailing() =
        runTest {
            val fake = FakeOnboardingApi().apply { levelTest = preparingTestOf() }
            val api =
                object : OnboardingApi by fake {
                    override suspend fun prepareLevelTest(
                        session: AuthenticatedSession,
                        goalId: String,
                    ): LanguageLevelTestGeneration = unknownValue("LanguageLevelTestGeneration.status")
                }

            assertTrue(store(api).prepareLevelTest(UUID(0, 1).toString()) is WriteOutcome.Done)
            val asked = BankWait.asked((fake.levelTest as LanguageLevelTest.LanguageLevelTestPreparingValue).value, started = true, now = 0)
            assertEquals(GenerationRun.Status.Waiting, asked.run().status)
        }

    @Test
    fun whatTheLearnerAddsIsKeptWhateverKindOfSourceItIs() =
        runTest {
            suspend fun attached(source: Source): Any {
                val api =
                    object : OnboardingApi by FakeOnboardingApi() {
                        override suspend fun attach(
                            session: AuthenticatedSession,
                            request: CreateUploadRequest,
                        ) = source
                    }
                return store(api).attachText("Notes", "en")
            }

            val known = attached(knownValue("Source.kind"))
            assertTrue(known is WriteOutcome.Done<*>)
            assertEquals(known, attached(unknownValue("Source.kind")))
            assertEquals(known, attached(unknownValue("Source.visibility")))
        }
}
