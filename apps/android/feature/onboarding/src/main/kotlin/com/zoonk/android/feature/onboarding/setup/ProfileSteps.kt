package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.LocalQuestionTouch
import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.android.feature.profile.ProfileDraft
import com.zoonk.android.feature.profile.ProfileQuestionBody
import com.zoonk.android.feature.profile.profileJobPrefill
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.profile.profileQuestionDescription
import com.zoonk.android.feature.profile.profileQuestionTitle
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.ProfileQuestion

@Composable
internal fun ColumnScope.ProfileStep(
    step: PathOnboardingStep,
    view: PathOnboarding,
    vm: GoalSetupViewModel,
) {
    val id = step.profileQuestion ?: return
    val question = view.profile.questions.first { it.id == id }
    val role = profileJobPrefill(view.goal.details.text("role"))
    val draft = vm.profileDraft(question, role)
    val answer = draft.submitted(question)
    val memory = view.profile.memoryEnabled
    val valid = answer.valid(id, memory)
    val save: () -> Unit = { vm.answer(answer.onboardingInput(id, memory), profileAnswer = answer) }
    val pending = vm.answerPending

    StepForm(
        title = profileQuestionTitle(id),
        description = profileQuestionDescription(id),
        pending = pending,
        canContinue = valid,
        onContinue = { save() },
        // Skip is the "none" answer (rule 10): it declines, so the question isn't asked again at the next goal.
        onSkip = { vm.answer(ProfileDraft(declined = true).onboardingInput(id, memory)) },
        skipLabel = stringResource(R.string.profile_questions_prefer_not).takeIf { id == ProfileQuestion.ADDRESS_FORM },
    ) {
        val touch = LocalQuestionTouch.current
        ProfileQuestionBody(
            question,
            draft,
            {
                touch()
                vm.changeProfile(id, it)
            },
            enabled = !pending,
            memoryEnabled = memory,
            role = role,
            suggested = id == ProfileQuestion.LEARNING_SUPPORT && vm.supportsSuggested,
            declineAsSkip = true,
        )
    }
}
