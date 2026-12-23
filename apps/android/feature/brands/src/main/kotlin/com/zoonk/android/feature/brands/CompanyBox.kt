package com.zoonk.android.feature.brands

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.MaterialBox
import com.zoonk.android.feature.onboarding.start.MaterialGoalBox
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandRequestFilesInner
import java.util.UUID

/**
 * A company's box: what the learner wants to get done, in words, a photo, a file or a link. Sending it saves a request,
 * which opens at its own address while it's read. [replacing] is the learner's earlier request the box puts back, to
 * change it.
 */
class CompanyBoxViewModel(
    private val brandSlug: String,
    private val requests: BrandRequestsStore,
    material: OnboardingStore,
    handle: SavedStateHandle,
    private val replacing: UUID? = null,
    sentWords: String = "",
    sentFiles: List<AttachedSource> = emptyList(),
) : ViewModel() {
    val visit = Visit()

    /** The request the box was sent as. */
    val sent = visit.outcome<String>()

    private val refused = visit.outcome<GoalError>()

    val error get() = refused.value

    val box =
        MaterialBox(
            material,
            handle,
            key = "company",
            viewModelScope,
            visit,
            sentWords = sentWords,
            sent = sentFiles,
            send = ::send,
        )

    private suspend fun send(
        words: String,
        sourceIds: List<String>,
        language: String,
    ) {
        refused.clear()
        val started = visit.number
        when (val outcome = requests.send(brandSlug, words, sourceIds, language, replacing)) {
            is WriteOutcome.Done -> {
                box.clear()
                sent.send(started, outcome.value.id.toString())
            }

            is WriteOutcome.Refused -> {
                val refusal = outcome.refusal
                if (refusal is Refusal.MaterialUnavailable) {
                    box.markGone(refusal.sourceIds)
                } else {
                    refused.send(started, outcome.startError())
                }
            }

            WriteOutcome.Failed -> {
                refused.send(started, outcome.startError())
            }

            WriteOutcome.Obsolete -> {}
        }
    }

    override fun onCleared() = box.close()
}

/** A company's box on its page, or over [sent] to change it, which [onSent] opens as a new request. */
@Composable
internal fun CompanyBox(
    brandSlug: String,
    example: String,
    app: AppContainer,
    navigator: AppNavigator,
    modifier: Modifier = Modifier,
    sent: BrandRequest? = null,
    onSent: (String) -> Unit,
) {
    val files = sent?.files?.map { AttachedSource(it.id.toString(), title = it.label(), kind = it.kind.material) }.orEmpty()
    val model =
        viewModel(key = "company-box-$brandSlug-${sent?.id}") {
            CompanyBoxViewModel(
                brandSlug,
                app.brandRequests,
                app.onboarding,
                createSavedStateHandle(),
                replacing = sent?.id,
                sentWords = sent?.words.orEmpty(),
                sentFiles = files,
            )
        }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val allowance by app.subscriptions.allowance.collectShown()
    val guest = (session as? SessionState.SignedIn)?.isGuest != false
    VisitOf(model.visit)
    ActOn(model.sent, onSent)

    MaterialGoalBox(
        model.box,
        app.onboarding.sources,
        navigator::open,
        placeholder = example,
        modifier = modifier,
        note = if (guest && sent == null) stringResource(R.string.onboarding_start_free) else null,
        guest = guest,
        allowance = allowance.value,
    ) {
        GoalErrorAlert(
            model.error,
            onCreateAccount = { navigator.open(AppRoute.Login) },
            onOpenPlan = { navigator.open(AppRoute.Plan()) },
            onSubscribe = { navigator.open(AppRoute.Subscription) },
        )
    }
}

/** A sent file by what it is: its name stayed behind, and the learner knows which one they sent. */
@Composable
private fun BrandRequestFilesInner.label(): String = stringResource(if (isPhoto) R.string.brands_your_photo else R.string.brands_your_file)

internal val BrandRequestFilesInner.isPhoto get() = kind == BrandRequestFilesInner.Kind.PHOTO

private val BrandRequestFilesInner.Kind.material
    get() = if (this == BrandRequestFilesInner.Kind.PHOTO) MaterialKind.Photo else MaterialKind.File
