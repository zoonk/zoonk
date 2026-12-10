package com.zoonk.android.feature.onboarding.setup

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.android.feature.profile.ProfileDraft
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import com.zoonk.api.models.ProfileQuestionViewSaved
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class ProfileAnswerRecoveryTest {
    @Test
    fun aSkipMovesOnAtOnceDropsTheDraftAndASkipThatDidNotGoThroughGoesOutAgain() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val models = ViewModelStore()
            try {
                val api = FakeOnboardingApi()
                val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
                val store = OnboardingStore(api, AppCache(session, backgroundScope), session) { SignInResult.SignedIn }
                val vm = GoalSetupViewModel(store, null, SavedStateHandle(), GOAL_ID)
                models.put("profile", vm)
                vm.begin(setupView(listOf("watch", "plan")))
                val question =
                    ProfileQuestionView(ProfileQuestion.WATCH, emptyList(), ProfileQuestionViewSaved(emptyList(), emptyList(), ""), null, 1)
                vm.changeProfile(ProfileQuestion.WATCH, ProfileDraft(picks = listOf("sciFi"), text = "Star Trek"))
                api.refusal = ApiException(ApiError.Network)
                assertTrue(vm.answer(ProfileDraft(declined = true).onboardingInput(ProfileQuestion.WATCH, memoryEnabled = true)))
                assertEquals(PathOnboardingStep.PLAN, vm.flow.current)
                assertEquals(ProfileDraft(), vm.profileDraft(question, null))
                runCurrent()
                assertTrue(vm.flow.queue.failed)
                api.refusal = null
                api.reply = { _, _ -> setupView(listOf("plan")) }
                vm.retry()
                runCurrent()
                assertEquals(2, api.answers.size)
                assertTrue(
                    vm.flow.queue.answers
                        .isEmpty(),
                )
            } finally {
                models.clear()
                Dispatchers.resetMain()
            }
        }

    @Test
    fun skippingConditionsTakesBackTheSupportsTheirPicksPrechecked() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val models = ViewModelStore()
            try {
                val support =
                    ProfileQuestionView(
                        ProfileQuestion.LEARNING_SUPPORT,
                        emptyList(),
                        ProfileQuestionViewSaved(emptyList(), emptyList(), ""),
                        null,
                        1,
                    )
                val view = { steps: List<String> ->
                    setupView(steps).let { it.copy(profile = it.profile.copy(questions = listOf(support))) }
                }
                val api = FakeOnboardingApi()
                api.reply = { _, _ -> view(listOf("learningSupport", "plan")) }
                val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
                val store = OnboardingStore(api, AppCache(session, backgroundScope), session) { SignInResult.SignedIn }
                val vm = GoalSetupViewModel(store, null, SavedStateHandle(), GOAL_ID)
                models.put("profile", vm)
                api.setup = { view(listOf("conditions", "learningSupport", "plan")) }
                store.onboardings[GOAL_ID].refresh()
                vm.begin(view(listOf("conditions", "learningSupport", "plan")))
                val picks = ProfileDraft(picks = listOf("adhd"))
                vm.answer(picks.onboardingInput(ProfileQuestion.CONDITIONS, true), profileAnswer = picks)
                assertTrue(vm.supportsSuggested)
                vm.back()
                vm.answer(ProfileDraft(declined = true).onboardingInput(ProfileQuestion.CONDITIONS, true))
                assertFalse(vm.supportsSuggested)
                assertEquals(ProfileDraft.from(support), vm.profileDraft(support, null))
            } finally {
                models.clear()
                Dispatchers.resetMain()
            }
        }
}
