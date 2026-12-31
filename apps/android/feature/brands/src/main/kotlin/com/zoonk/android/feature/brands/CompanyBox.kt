package com.zoonk.android.feature.brands

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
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
import com.zoonk.android.feature.onboarding.sendAttempt
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.MaterialBox
import com.zoonk.android.feature.onboarding.start.MaterialGoalBox
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandRequestFilesInner
import java.util.UUID

/**
 * What a learner brings to a company's page, in words, a photo, a file or a link. [ask] sends it, and answers with where it
 * opens while it's read. [sentWords] and [sentFiles] open the box with an earlier request, to change it.
 */
class CompanyBoxViewModel(
    material: OnboardingStore,
    handle: SavedStateHandle,
    sentWords: String = "",
    sentFiles: List<AttachedSource> = emptyList(),
    private val ask: suspend (words: String, sourceIds: List<String>, language: String) -> WriteOutcome<AppRoute>,
) : ViewModel() {
    val visit = Visit()

    /** Where what was asked opens. */
    val sent = visit.outcome<AppRoute>()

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
        when (val outcome = ask(words, sourceIds, language)) {
            is WriteOutcome.Done -> {
                box.clear()
                sent.send(started, outcome.value)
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

private fun <T> WriteOutcome<T>.opens(route: (T) -> AppRoute): WriteOutcome<AppRoute> =
    when (this) {
        is WriteOutcome.Done -> WriteOutcome.Done(route(value))
        is WriteOutcome.Refused -> this
        WriteOutcome.Failed -> WriteOutcome.Failed
        WriteOutcome.Obsolete -> WriteOutcome.Obsolete
    }

private fun BrandRequestsStore.asks(
    brandSlug: String,
    replacing: UUID? = null,
): suspend (String, List<String>, String) -> WriteOutcome<AppRoute> =
    { words, sourceIds, language ->
        send(brandSlug, words, sourceIds, language, replacing).opens { AppRoute.Ask(it.id.toString()) }
    }

/**
 * The box of a brand's page: its company answers what's asked, and where nobody runs the page yet it becomes a goal like any
 * other.
 */
@Composable
internal fun rememberBrandBox(
    brand: BrandProfile,
    app: AppContainer,
): CompanyBoxViewModel =
    viewModel(key = "company-box-${brand.slug}") {
        CompanyBoxViewModel(
            app.onboarding,
            createSavedStateHandle(),
            ask =
                if (brand.isClaimed) {
                    app.brandRequests.asks(brand.slug)
                } else {
                    { words, sourceIds, language ->
                        val attempt = AnalyticsEvent.GoalTyped(hasAttachment = sourceIds.isNotEmpty())
                        val sources = sourceIds.map(UUID::fromString).ifEmpty { null }
                        app.onboarding
                            .sendAttempt(attempt, app.analytics, words, language, sources)
                            .opens { AppRoute.StartGoal(draftId = it.id.toString()) }
                    }
                },
        )
    }

/** The box over the learner's earlier request, [sent], to change it, which [onSent] opens as a new one. */
@Composable
internal fun ChangeRequestBox(
    sent: BrandRequest,
    app: AppContainer,
    navigator: AppNavigator,
    onSent: (AppRoute) -> Unit,
) {
    val files = sent.files.map { AttachedSource(it.id.toString(), title = it.label(), kind = it.kind.material) }
    val model =
        viewModel(key = "company-box-${sent.company.slug}-${sent.id}") {
            CompanyBoxViewModel(
                app.onboarding,
                createSavedStateHandle(),
                sentWords = sent.words,
                sentFiles = files,
                ask = app.brandRequests.asks(sent.company.slug, replacing = sent.id),
            )
        }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val allowance by app.subscriptions.allowance.collectShown()
    VisitOf(model.visit)
    ActOn(model.sent, onSent)

    MaterialGoalBox(
        model.box,
        app.onboarding.sources,
        navigator::open,
        placeholder = stringResource(R.string.brands_example, sent.company.name),
        guest = session.isVisiting,
        allowance = allowance.value,
    ) {
        GoalErrorAlert(model.error, navigator::open)
    }
}

/** Nobody signed in with an account of their own, so what they add keeps to a guest's bounds. */
internal val SessionState.isVisiting: Boolean get() = (this as? SessionState.SignedIn)?.isGuest != false

/** A sent file by what it is: its name stayed behind, and the learner knows which one they sent. */
@Composable
private fun BrandRequestFilesInner.label(): String = stringResource(if (isPhoto) R.string.brands_your_photo else R.string.brands_your_file)

internal val BrandRequestFilesInner.isPhoto get() = kind == BrandRequestFilesInner.Kind.PHOTO

private val BrandRequestFilesInner.Kind.material
    get() = if (this == BrandRequestFilesInner.Kind.PHOTO) MaterialKind.Photo else MaterialKind.File
