package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.android.feature.profile.ProfileDraft
import com.zoonk.android.feature.profile.ProfileQuestionBody
import com.zoonk.android.feature.profile.profileJobPrefill
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.profile.profileQuestionDescription
import com.zoonk.android.feature.profile.profileQuestionTitle
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ForwardIcon
import com.zoonk.android.ui.components.TextButton
import com.zoonk.api.models.PathGoal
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
    val holdsAnswer = draft.declined || !draft.empty(id, memory)
    val save: () -> Unit = { vm.answer(answer.onboardingInput(id, memory), profileAnswer = answer) }
    val wait = LocalSetupWait.current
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
        notice = {
            if (view.goal.kind == PathGoal.Kind.LEARN && wait.firstLesson?.ready == true && wait.onStartLesson != null) {
                FlowRow(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        stringResource(R.string.profile_questions_lesson_ready),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    TextButton(
                        onClick = {
                            // The answer joins the others on their way, and the lesson opens now.
                            if (holdsAnswer && valid) save()
                            wait.onStartLesson.invoke()
                        },
                        enabled = !pending,
                        focusableWhenDisabled = pending,
                        size = ButtonSize.Small,
                        trailingIcon = ForwardIcon,
                    ) {
                        Text(
                            stringResource(
                                if (holdsAnswer &&
                                    valid
                                ) {
                                    R.string.profile_questions_save_start_lesson
                                } else {
                                    R.string.profile_questions_start_lesson
                                },
                            ),
                        )
                    }
                }
            }
        },
    ) {
        ProfileQuestionBody(
            question,
            draft,
            { vm.changeProfile(id, it) },
            enabled = !pending,
            memoryEnabled = memory,
            role = role,
            suggested = id == ProfileQuestion.LEARNING_SUPPORT && vm.supportsSuggested,
            declineAsSkip = true,
        )
    }
}
