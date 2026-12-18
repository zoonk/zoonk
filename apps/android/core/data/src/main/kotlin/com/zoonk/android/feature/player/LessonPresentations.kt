package com.zoonk.android.feature.player

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.android.data.recode
import com.zoonk.android.data.value
import com.zoonk.api.models.ChangeLessonPresentationRequest
import com.zoonk.api.models.LessonFormContent
import com.zoonk.api.models.LessonPresentation
import com.zoonk.api.models.LessonPresentationAppliedInner
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TeachingChangeDecision
import com.zoonk.api.models.TutorFigure
import java.util.UUID

data class LessonViewKey(
    val goal: UUID,
    val lesson: UUID,
)

class LessonPresentations(
    private val api: ApiClients,
    private val cache: AppCache,
) {
    val views =
        cache.keyed<LessonViewKey, LessonPresentation>(
            Audience.SignedIn,
            setOf(DataDomain.LearningProfile, DataDomain.Memory),
        ) { session, key ->
            if (session == null) return@keyed null
            try {
                perform { api.clients(session).libraryLessons.getLessonPresentation(key.goal, key.lesson) }
            } catch (error: ApiException) {
                if (error.error == ApiError.NotFound) null else throw error
            }
        }

    suspend fun prepare(
        key: LessonViewKey,
        step: UUID,
        form: ChangeLessonPresentationRequest.Form,
    ): Boolean {
        val resource = views[key]
        val revision = resource.revision
        val request = ChangeLessonPresentationRequest(ChangeLessonPresentationRequest.Action.PREPARE, form, step)
        val result =
            cache.request(shows = null) { session ->
                perform { api.streamingClients(session).libraryLessons.changeLessonPresentation(key.goal, key.lesson, request) }
            }
        val view = (result as? MutationResult.Done)?.value ?: return false
        if (view.stepId != step || revision != resource.revision || view.ready.none { it.name == form.value }) return false
        val current = resource.state.value.value
        resource.replace(
            view.copy(
                applied = view.applied ?: current?.applied,
                suppressedPictureStepIds = view.suppressedPictureStepIds ?: current?.suppressedPictureStepIds,
            ),
        )
        return true
    }

    suspend fun picked(
        key: LessonViewKey,
        step: UUID,
        form: ChangeLessonPresentationRequest.Form,
    ) {
        val request = ChangeLessonPresentationRequest(ChangeLessonPresentationRequest.Action.PICKED, form, step)
        cache.mutate(shows = null) { session ->
            perform { api.clients(session).libraryLessons.changeLessonPresentation(key.goal, key.lesson, request) }
        }
    }

    internal fun replacing(
        key: LessonViewKey,
        step: UUID,
        decision: TeachingChangeDecision,
    ) = views[key].let { resource ->
        val view = resource.state.value.value ?: LessonPresentation(emptyList(), null, null, emptyList(), step, null)
        resource.replacing(view.afterDecision(step, decision))
    }
}

internal fun LessonPresentation.afterDecision(
    step: UUID,
    decision: TeachingChangeDecision,
): LessonPresentation {
    val change = decision.change
    val figure = decision.figure
    val kept = applied.orEmpty().filterNot { it.changeId == change.id }
    if (change.status == TeachingChange.Status.UNDONE) return copy(applied = kept)
    if (change.status != TeachingChange.Status.APPLIED || TeachingChange.Reach.SCREEN !in change.reach ||
        figure?.status != TutorFigure.Status.READY
    ) {
        return this
    }
    val content = figure.content ?: return this
    val form = LessonPresentationAppliedInner.Form.entries.firstOrNull { it.value == figure.form.value } ?: return this
    val drawing = LessonPresentationAppliedInner(change.id, content.recode(), form, step)
    return copy(applied = listOf(drawing) + kept)
}

val LessonFormContent.name: String?
    get() =
        when (this) {
            is LessonFormContent.LessonFormContentExploreFormValue -> value.form.value
            is LessonFormContent.LessonFormContentFormStepsValue -> value.form.value
            is LessonFormContent.LessonFormContentFormSceneValue -> value.form.value
            is LessonFormContent.LessonFormContentFormTableValue -> value.form.value
            is LessonFormContent.LessonFormContentUnknownValue -> null
        }
