package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.plan.reasonTitleResource
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingAnswerInputReason
import com.zoonk.api.models.PathOnboardingLanguageAim
import java.util.Locale

@Composable
internal fun ColumnScope.ReasonStep(
    subject: String,
    aim: PathOnboardingLanguageAim?,
    certificateExample: String?,
    pending: Boolean,
    words: UnsentWords,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
) {
    val reason = words.values[0]
    val typed = words.values[1]
    val certificate = reason == "certificate"
    val canContinue = reason.isNotEmpty() && (!certificate || typed.isNotBlank())
    StepForm(
        title = stringResource(R.string.onboarding_reason_title),
        why = stringResource(R.string.onboarding_why_reason),
        subject = subject,
        pending = pending,
        canContinue = canContinue,
        onContinue = {
            reason.takeIf { it.isNotEmpty() }?.let { chosen ->
                onAnswer(
                    PathOnboardingAnswerInput.PathOnboardingAnswerInputReasonValue(
                        PathOnboardingAnswerInputReason(
                            PathOnboardingAnswerInputReason.Question.REASON,
                            PathOnboardingAnswerInputReason.Reason.entries.first { it.value == chosen },
                            typed.trim().takeIf { chosen == "certificate" || chosen == "other" }?.ifBlank { null },
                        ),
                    ),
                )
            }
        },
        onSkip = {
            onAnswer(
                PathOnboardingAnswerInput.PathOnboardingAnswerInputReasonValue(
                    PathOnboardingAnswerInputReason(
                        PathOnboardingAnswerInputReason.Question.REASON,
                        PathOnboardingAnswerInputReason.Reason.OTHER,
                        null,
                    ),
                ),
            )
        },
    ) { continueStep ->
        ChoiceList(
            choices =
                aim?.reasons.orEmpty().map { row ->
                    val key = row.reason.value
                    Choice(
                        key,
                        stringResource(requireNotNull(reasonTitleResource(key))),
                        if (key == "certificate") {
                            certificateExample?.let { stringResource(R.string.essay_for_example, it) }
                        } else {
                            stringResource(
                                when (key) {
                                    "travel" -> R.string.onboarding_reason_travel_description
                                    "talk" -> R.string.onboarding_reason_talk_description
                                    "work" -> R.string.onboarding_reason_work_description
                                    "fluent" -> R.string.onboarding_reason_fluent_description
                                    else -> R.string.onboarding_reason_other_description
                                },
                            )
                        },
                    )
                },
            value = reason,
            label = stringResource(R.string.onboarding_reason_choices),
            readOnly = pending,
            onChange = { key ->
                if (reason != key) {
                    words.fields[0].setTextAndPlaceCursorAtEnd(key)
                    words.fields[1].clearText()
                }
            },
        )
        if (certificate || reason == "other") {
            AnswerField(
                label = stringResource(if (certificate) R.string.onboarding_reason_which_exam else R.string.onboarding_reason_your_words),
                placeholder = null,
                state = words.fields[1],
                focusFirst = false,
                enabled = !pending,
                onDone = { if (canContinue && !pending) continueStep() },
            )
        }
    }
}

internal fun certificateExample(
    language: String?,
    region: String?,
): String? {
    val tag = language?.let(Locale::forLanguageTag) ?: return null
    return when (tag.language) {
        "de" -> {
            "Goethe-Zertifikat"
        }

        "en" -> {
            "IELTS"
        }

        "es" -> {
            "DELE"
        }

        "fr" -> {
            "DELF"
        }

        "it" -> {
            "CELI"
        }

        "ja" -> {
            "JLPT"
        }

        "ko" -> {
            "TOPIK"
        }

        "pt" -> {
            val tagRegion = tag.country.takeIf { tag.script.isEmpty() || tag.script == "Latn" }
            when (region ?: tagRegion) {
                "BR" -> "Celpe-Bras"
                "PT" -> "CAPLE"
                else -> "ACTFL OPI"
            }
        }

        "zh" -> {
            "HSK"
        }

        else -> {
            null
        }
    }
}
