package com.zoonk.android.feature.plan

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Written
import com.zoonk.android.feature.onboarding.examGoal
import com.zoonk.api.models.Goal
import com.zoonk.api.models.GoalContentCountry
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanBasesAdvice
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanChangeDecisionInput
import com.zoonk.api.models.PlanChangePreview
import com.zoonk.api.models.PlanChangeResult
import com.zoonk.api.models.PlanTimeToCover
import com.zoonk.api.models.SkillOutline
import com.zoonk.api.models.SkillOutlineGeneration
import com.zoonk.api.models.StudyNext
import com.zoonk.api.models.Syllabus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import java.util.UUID
import kotlin.time.Instant

/** For a test that never reads the learner summary a goal's saves update. */
fun PlanStore(
    api: PlanApi,
    cache: AppCache,
) = PlanStore(api, cache, cache.resource(Audience.SignedIn) { null })

class FakePlanApi : PlanApi {
    var plans = 0
    var changed = false
    var statusFailure: ApiException? = null

    /** Holds a goal's status change until completed. */
    var statusGate: CompletableDeferred<Unit>? = null
    var continueGate: CompletableDeferred<Unit>? = null

    /** Holds a goal's language country or content country change until completed. */
    var goalGate: CompletableDeferred<Unit>? = null
    var goalFailure: ApiException? = null
    val statuses = mutableListOf<LearnerSummaryGoal.Status>()
    val askedSince = mutableListOf<Instant>()
    var changeFailure: ApiException? = null

    /** What a change answers in place of applying, such as core's unchanged. */
    var changeAnswer: PlanChangeResult? = null
    var previewFailure: ApiException? = null
    var planFailure: ApiException? = null

    /** Holds a change asking for one of these operations until its gate opens. */
    val gates = mutableMapOf<PlanOp, CompletableDeferred<Unit>>()
    var createdAt: (List<PlanOp>) -> String = { "2026-10-28T12:00:00Z" }
    var changeId: (List<PlanOp>) -> String = { CHANGE_ID }

    /** Holds every plan read until it opens. */
    var planGate: CompletableDeferred<Unit>? = null
    val changes = mutableListOf<List<PlanOp>>()
    val decisions = mutableListOf<PlanChangeDecisionInput.Status>()
    val decisionQuotes = mutableListOf<String?>()

    /** The next accept's answer when its numbers moved: still proposed, with a new quote. */
    var repriced: PlanChange? = null
    var shownPlan: Plan = plan()
    var shownSyllabus: Syllabus = syllabus()
    var timeToCover: PlanTimeToCover = timeToCover()
    var timeToCoverGate: CompletableDeferred<Unit>? = null
    var timeToCoverFailure: ApiException? = null
    var timeToCoverRequests = 0
    var previewGate: CompletableDeferred<Unit>? = null
    var preview = PlanChangePreview(finishDate = null, effect = null, feasibility = null, ready = true, unchanged = true)

    val examChoices = mutableListOf<Pair<String, List<String>>>()
    val toolAnswers = mutableListOf<ToolAnswer>()
    var toolGate: CompletableDeferred<Unit>? = null
    var toolFailure: ApiException? = null
    var advice = PlanBasesAdvice(daysLeft = 40, ready = true, recommended = PlanBasesAdvice.Recommended.ESSENTIAL)
    var advised = 0

    /** Holds the next recommendation, with the answer it had when asked, until it opens. */
    var adviceGate: CompletableDeferred<Unit>? = null

    /** Recommendations whose caller stopped waiting for them. */
    var adviceCancelled = 0
    var studyNext: StudyNext? = null
    var studyNextReads = 0
    var continued = 0
    var continueFailure: ApiException? = null

    var outline: () -> SkillOutline = { SkillOutline(emptyList(), SkillOutline.Status.AVAILABLE) }
    var outlineReads = 0

    /** Holds the far topic reads started while it's set, until it opens. */
    var outlineReadGate: CompletableDeferred<Unit>? = null
    var writeOutline: () -> SkillOutlineGeneration = { SkillOutlineGeneration(null, SkillOutlineGeneration.Status.WRITING) }

    /** Holds every far topic write until it opens. */
    var outlineGate: CompletableDeferred<Unit>? = null
    val outlineWrites = mutableListOf<UUID>()

    override suspend fun plan(
        session: AuthenticatedSession,
        goalId: UUID,
    ): Plan {
        planGate?.await()
        planFailure?.let { throw it }
        plans++
        return shownPlan
    }

    override suspend fun planChanged(
        session: AuthenticatedSession,
        goalId: UUID,
        since: Instant,
    ): Boolean {
        askedSince += since
        return changed
    }

    override suspend fun syllabus(
        session: AuthenticatedSession,
        goalId: UUID,
    ): Syllabus = shownSyllabus

    override suspend fun progress(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = progress()

    override suspend fun resumeChangesPlan(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = false

    override suspend fun buildingRunId(
        session: AuthenticatedSession,
        goalId: UUID,
    ): String? = null

    override suspend fun rebuild(
        session: AuthenticatedSession,
        goalId: UUID,
    ): String {
        goalWrite()
        return "run"
    }

    override suspend fun setStatus(
        session: AuthenticatedSession,
        goalId: UUID,
        status: LearnerSummaryGoal.Status,
    ) {
        statusGate?.await()
        statusFailure?.let { throw it }
        statuses += status
    }

    override suspend fun rename(
        session: AuthenticatedSession,
        goalId: UUID,
        displayName: String,
    ) = displayName

    override suspend fun setRegion(
        session: AuthenticatedSession,
        goalId: UUID,
        region: String?,
    ): Goal {
        goalWrite()
        return examGoal().copy(targetLanguage = "es", targetRegion = region, languageFlag = region?.lowercase() ?: "es")
    }

    override suspend fun setAudience(
        session: AuthenticatedSession,
        goalId: UUID,
        audience: String,
    ) {
        goalWrite()
    }

    override suspend fun setContentCountry(
        session: AuthenticatedSession,
        goalId: UUID,
        country: String?,
    ): Goal {
        goalWrite()
        return examGoal().copy(
            countryDependent = true,
            contentCountry =
                GoalContentCountry(
                    country ?: "US",
                    country ?: "United States",
                    editable = true,
                    kind = GoalContentCountry.Kind.CONTENT,
                    rebuild = GoalContentCountry.Rebuild.PREPARING,
                    source = GoalContentCountry.Source.PICKED,
                ),
        )
    }

    private suspend fun goalWrite() {
        goalGate?.await()
        goalFailure?.let { throw it }
    }

    override suspend fun change(
        session: AuthenticatedSession,
        goalId: UUID,
        operations: List<PlanOp>,
    ): PlanChangeResult {
        operations.firstNotNullOfOrNull { gates[it] }?.await()
        changeFailure?.let { throw it }
        changes += operations
        changeAnswer?.let { return it }
        return PlanChangeResult(
            change = planChange(createdAt = createdAt(operations), id = changeId(operations)),
            status = PlanChangeResult.Status.APPLIED,
        )
    }

    override suspend fun preview(
        session: AuthenticatedSession,
        goalId: UUID,
        operations: List<PlanOp>,
    ): PlanChangePreview {
        previewGate?.await()
        previewFailure?.let { throw it }
        return preview
    }

    override suspend fun decide(
        session: AuthenticatedSession,
        goalId: UUID,
        changeId: UUID,
        status: PlanChangeDecisionInput.Status,
        quote: String?,
    ): PlanChange {
        decisions += status
        decisionQuotes += quote
        return repriced?.takeIf { status == PlanChangeDecisionInput.Status.APPLIED }?.also { repriced = null }
            ?: planChange(status = status.value)
    }

    override suspend fun timeToCover(
        session: AuthenticatedSession,
        goalId: UUID,
    ): PlanTimeToCover {
        timeToCoverRequests++
        timeToCoverGate?.await()
        timeToCoverFailure?.let { throw it }
        return timeToCover
    }

    override suspend fun chooseExamOption(
        session: AuthenticatedSession,
        goalId: UUID,
        group: String,
        subjects: List<String>,
    ): PlanChangeResult {
        examChoices += group to subjects
        return PlanChangeResult(change = planChange(), status = PlanChangeResult.Status.APPLIED)
    }

    override suspend fun chooseTools(
        session: AuthenticatedSession,
        goalId: UUID,
        answer: ToolAnswer,
    ): Written<PlanChangeResult> {
        toolGate?.await()
        toolFailure?.let { throw it }
        toolAnswers += answer
        setupWritings.removeFirstOrNull()?.let { return Written.Writing(it) }
        return Written.Ready(PlanChangeResult(change = planChange(), status = PlanChangeResult.Status.APPLIED))
    }

    /** Runs the next tool choices answer with, one each, before the setup lesson is written. */
    val setupWritings = ArrayDeque<String>()

    override suspend fun basesAdvice(
        session: AuthenticatedSession,
        goalId: UUID,
    ): PlanBasesAdvice {
        advised++
        val answer = advice
        adviceGate?.let {
            adviceGate = null
            try {
                it.await()
            } catch (e: CancellationException) {
                adviceCancelled++
                throw e
            }
        }
        return answer
    }

    override suspend fun outline(
        session: AuthenticatedSession,
        goalId: UUID,
        skillId: UUID,
    ): SkillOutline {
        outlineReadGate?.await()
        outlineReads++
        return outline()
    }

    override suspend fun writeOutline(
        session: AuthenticatedSession,
        goalId: UUID,
        skillId: UUID,
    ): SkillOutlineGeneration {
        outlineGate?.await()
        outlineWrites += skillId
        return writeOutline()
    }

    override suspend fun end(
        session: AuthenticatedSession,
        goalId: UUID,
    ): GoalEnd {
        studyNextReads++
        return GoalEnd(studyNext, certificates = null)
    }

    override suspend fun continueAtNextLevel(
        session: AuthenticatedSession,
        goalId: UUID,
    ) {
        continueGate?.await()
        continueFailure?.let { throw it }
        continued++
    }
}
