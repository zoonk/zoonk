package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.materialCitationLabel
import com.zoonk.api.models.MaterialCitation

@Composable
internal fun AttachPanel(
    pending: Boolean,
    failure: WriteOutcome<*>?,
    onFile: (PickedFile) -> Unit,
    onText: (String) -> Unit,
    onLink: (String) -> Unit,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    uploads: ShownAllowance? = null,
) {
    PanelCard {
        Text(stringResource(R.string.onboarding_study_material), fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyLarge)
        Text(
            stringResource(R.string.onboarding_material_description),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        AttachControls(pending, failure, onFile, onText, onLink, onCreateAccount, onSubscribe, uploads = uploads)
    }
}

@Composable
internal fun SignUpPrompt(onCreateAccount: () -> Unit) {
    PanelCard {
        Text(stringResource(R.string.onboarding_study_material), fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyLarge)
        Text(
            stringResource(R.string.onboarding_material_sign_up),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        TextButton(onClick = onCreateAccount) { Text(stringResource(R.string.onboarding_create_account)) }
    }
}

@Composable
private fun PanelCard(content: @Composable () -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
    }
}

@Composable
internal fun MaterialIntentChoice(
    value: MaterialIntent?,
    onChange: (MaterialIntent) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.onboarding_intent_title))
        ChoiceList(
            choices =
                listOf(
                    Choice(
                        MaterialIntent.Exam,
                        stringResource(R.string.onboarding_intent_exam),
                        stringResource(R.string.onboarding_intent_exam_description),
                    ),
                    Choice(
                        MaterialIntent.Understand,
                        stringResource(R.string.onboarding_intent_understand),
                        stringResource(R.string.onboarding_intent_understand_description),
                    ),
                    Choice(
                        MaterialIntent.Questions,
                        stringResource(R.string.onboarding_intent_questions),
                        stringResource(R.string.onboarding_intent_questions_description),
                    ),
                ),
            value = value,
            label = stringResource(R.string.onboarding_intent_label),
            onChange = onChange,
        )
    }
}

data class MaterialTurn(
    val question: String,
    val outcome: WriteOutcome<com.zoonk.api.models.MaterialQuestionAnswer>,
)

@Composable
internal fun MaterialAnswer(
    outcome: WriteOutcome<com.zoonk.api.models.MaterialQuestionAnswer>,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
) {
    val answer = (outcome as? WriteOutcome.Done)?.value
    if (answer == null) {
        val refusal = (outcome as? WriteOutcome.Refused)?.refusal
        if (refusal is Refusal.Limit) {
            LimitNotice(refusal.limit.reached, LimitSubject.Questions, onCreateAccount, onSubscribe)
            return
        }
        Text(
            stringResource(
                when (refusal) {
                    Refusal.SignUpRequired -> R.string.onboarding_question_sign_in
                    Refusal.SlowDown -> R.string.onboarding_question_slow_down
                    else -> R.string.onboarding_question_failed
                },
            ),
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
        return
    }

    OutlinedCard {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(answer.answer, style = MaterialTheme.typography.bodyLarge)
            if (answer.citations.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    answer.citations.forEach { citation ->
                        val label = materialCitationLabel(citation.title, citation.page, citation.unit == MaterialCitation.Unit.SLIDE)
                        Eyebrow(text = label, icon = R.drawable.ic_description)
                    }
                }
            }
        }
    }
}
