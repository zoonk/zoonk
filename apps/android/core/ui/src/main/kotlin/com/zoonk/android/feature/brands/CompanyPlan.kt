package com.zoonk.android.feature.brands

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.goalErrorMessage
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.api.models.BrandOpening
import kotlinx.coroutines.launch

/** What stopped a plan with a company. */
sealed interface CompanyPlanStop {
    /** The company closed the job meanwhile. */
    data object Closed : CompanyPlanStop

    /** The company took the course off its page meanwhile. */
    data object Gone : CompanyPlanStop

    /** The company doesn't pay for this, so it takes the learner's own subscription. */
    data object Subscribe : CompanyPlanStop

    data object Failed : CompanyPlanStop

    data class Refused(
        val error: GoalError,
    ) : CompanyPlanStop
}

/**
 * Starting a plan with a company, from what the learner brought to it, one of its courses or one of its jobs: [request] asks for it, and
 * a company that sees who learns with it has the learner agree first, once.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class CompanyPlanViewModel(
    handle: SavedStateHandle,
    private val request: suspend (agreed: Boolean, place: String?) -> WriteOutcome<CompanyPlanStart>,
) : ViewModel() {
    /** The opening picked for a job in several places, kept while the learner is asked to accept what the company sees. */
    private var place by handle.saveable(key = "place") { mutableStateOf<String?>(null) }

    /** The learner is asked to accept what the company sees. */
    var asksConsent by handle.saveable(key = "asksConsent") { mutableStateOf(false) }
        private set

    val visit = Visit(onEnd = { asksConsent = false })

    val started = visit.outcome<CompanyPlanStart>()

    private val stopped = visit.outcome<CompanyPlanStop>()

    val stop get() = stopped.value

    var isStarting by mutableStateOf(false)
        private set

    fun start(
        agreed: Boolean = false,
        place: String? = this.place,
    ) {
        if (isStarting) return
        isStarting = true
        this.place = place
        stopped.clear()
        val visited = visit.number
        viewModelScope.launch {
            val outcome = request(agreed, place)
            isStarting = false
            when (outcome) {
                is WriteOutcome.Done -> {
                    settle(outcome.value, agreed, visited)
                }

                is WriteOutcome.Refused -> {
                    stopped.send(visited, CompanyPlanStop.Refused(outcome.startError()))
                }

                WriteOutcome.Failed -> {
                    stopped.send(visited, CompanyPlanStop.Failed)
                }

                WriteOutcome.Obsolete -> {}
            }
        }
    }

    fun dismissConsent() {
        if (isStarting) return
        asksConsent = false
        stopped.clear()
    }

    private fun settle(
        answer: CompanyPlanStart,
        agreed: Boolean,
        visited: Int,
    ) {
        if (visited != visit.number) return
        when (answer) {
            CompanyPlanStart.Started -> {
                asksConsent = false
                started.send(visited, answer)
            }

            CompanyPlanStart.ConsentNeeded -> {
                // An answer that still asks after the learner agreed can't be accepted here.
                if (agreed) stopped.send(visited, CompanyPlanStop.Failed) else asksConsent = true
            }

            CompanyPlanStart.CourseGone -> {
                asksConsent = false
                stopped.send(visited, CompanyPlanStop.Gone)
            }

            CompanyPlanStart.JobClosed -> {
                asksConsent = false
                stopped.send(visited, CompanyPlanStop.Closed)
            }

            CompanyPlanStart.SubscriptionNeeded -> {
                asksConsent = false
                stopped.send(visited, CompanyPlanStop.Subscribe)
            }
        }
    }
}

/** Holds [plan]'s visit on the screen that offers it: a started plan opens as Learn, and the one question opens over the screen. */
@Composable
fun CompanyPlanVisit(
    plan: CompanyPlanViewModel,
    company: BrandMark,
    /** It has open jobs, and sees who prepares for them too. */
    isHiring: Boolean,
    app: AppContainer,
    navigator: AppNavigator,
) {
    VisitOf(plan.visit)
    ActOn(plan.started) { navigator.showRoot(AppTab.Learn) }
    if (plan.asksConsent) ContinueToBrandSheet(plan, company, isHiring, app)
}

val CompanyPlanStop?.needsAccount: Boolean get() = this is CompanyPlanStop.Refused && error.needsAccount

/** The bar's main action: [label] starts the plan, unless one thing has to come first. */
@Composable
fun CompanyPlanAction(
    plan: CompanyPlanViewModel,
    label: String,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier,
) {
    val stop = plan.stop
    when {
        stop == CompanyPlanStop.Subscribe -> {
            Button(onClick = { navigate(AppRoute.Subscription) }, modifier = modifier) {
                Text(stringResource(R.string.subscription_subscribe))
            }
        }

        stop.needsAccount -> {
            Button(onClick = { navigate(AppRoute.Login) }, modifier = modifier) {
                Text(stringResource(R.string.onboarding_create_account))
            }
        }

        else -> {
            Button(onClick = { plan.start() }, modifier = modifier, busy = plan.isStarting && !plan.asksConsent) { Text(label) }
        }
    }
}

/** Over a job's actions: what stopped the plan, else who pays and what the company learns if someone prepares. */
@Composable
fun jobPlanNote(
    plan: CompanyPlanViewModel,
    company: String,
    job: BrandOpening,
): (@Composable () -> Unit)? {
    val stop = plan.stop.takeIf { !plan.asksConsent }
    if (stop != null || !job.isSharedWithCompany) return companyPlanNote(stop)
    val line = stringResource(if (job.isPaidByCompany) R.string.brands_job_paid_note else R.string.brands_job_note, company)
    return { GateWords(title = null, line = line) }
}

/** What the bar says over its actions; null when nothing stopped the plan, or the page says it. */
@Composable
fun companyPlanNote(stop: CompanyPlanStop?): (@Composable () -> Unit)? =
    when (stop) {
        CompanyPlanStop.Subscribe -> {
            { GateWords(title = null, line = stringResource(R.string.brands_job_subscribe)) }
        }

        // A course that's gone leaves the page with it, so this shows only where the page couldn't be read again.
        CompanyPlanStop.Failed, CompanyPlanStop.Gone -> {
            { BarError(stringResource(R.string.brands_plan_failed)) }
        }

        is CompanyPlanStop.Refused -> {
            {
                val message = goalErrorMessage(stop.error)
                if (stop.error.needsAccount || stop.error is GoalError.Limit) GateWords(title = null, line = message) else BarError(message)
            }
        }

        CompanyPlanStop.Closed, null -> {
            null
        }
    }
