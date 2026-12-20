package com.zoonk.android.feature.player

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.value
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.tutor.FakeTutorApi
import com.zoonk.android.feature.tutor.TutorThread
import com.zoonk.android.feature.tutor.TutorThreadKey
import com.zoonk.android.feature.tutor.TutorTurn
import com.zoonk.android.feature.tutor.turn
import com.zoonk.android.feature.tutor.tutorStore
import com.zoonk.api.models.AppliedFigure
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TeachingChangeDecision
import com.zoonk.api.models.TeachingChangeDecisionInput
import com.zoonk.api.models.TutorFigure
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID

class AppliedDrawingTest {
    @Test
    fun undoRestoresThePreviousDrawingAndALateDecisionCannotCrossAccounts() =
        runTest {
            val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
            val cache = AppCache(session, backgroundScope)
            val step = UUID.randomUUID()
            val original = AppliedFigure(UUID.randomUUID(), Json.parseToJsonElement("""{"template":"table"}"""), step)
            val lesson = LessonLoad.Ready(playable(emptyList()).copy(appliedFigures = listOf(original)))
            val player = LessonPlayerStore(FakeLessonPlayerApi(lesson), cache)
            val resource = player.lesson(LESSON_ID)
            resource.replace(lesson)
            val api = FakeTutorApi()
            val store = tutorStore(api, cache, session, player)
            val key = TutorThreadKey.Step(LESSON_ID, step.toString())
            val content = Json.parseToJsonElement("""{"template":"workedSteps","fields":{"steps":["Multiply by 3","Add 1"]}}""")
            val figure = TutorFigure(content, TutorFigure.Form.WORKED_STEPS, UUID.randomUUID(), TutorFigure.Status.READY)
            val request =
                TeachingChange(
                    canApply = true,
                    form = TeachingChange.Form.WORKED_STEPS,
                    id = UUID.randomUUID(),
                    status = TeachingChange.Status.PROPOSED,
                )
            val card = turn("one", TutorTurn.Status.Completed, "Here.").copy(figure = figure, teachingChange = request)
            store.threads[key].replace(TutorThread.Empty.copy(turns = listOf(card)))

            fun figures() = (resource.state.value.value as LessonLoad.Ready).lesson.appliedFigures
            api.teachingDecision = { _, input ->
                TeachingChangeDecision(request.copy(status = TeachingChange.Status.valueOf(input.status.name)), figure)
            }
            val apply = TeachingChangeDecisionInput(TeachingChangeDecisionInput.Status.APPLIED)
            store.decideTeachingChange(key, card, apply)
            assertEquals(listOf(AppliedFigure(request.id, content, step), original), figures())
            assertEquals(request.id, (resource.state.value.value as LessonLoad.Ready).lesson.pendingChangeId)
            store.decideTeachingChange(key, card, TeachingChangeDecisionInput(TeachingChangeDecisionInput.Status.UNDONE))
            assertEquals(listOf(original), figures())

            val check = TutorThreadKey.Step(LESSON_ID, UUID.randomUUID().toString())
            val preference = card.copy(figure = null)
            store.threads[check].replace(TutorThread.Empty.copy(turns = listOf(preference)))
            api.teachingDecision = { _, _ -> TeachingChangeDecision(request.copy(status = TeachingChange.Status.APPLIED), null) }
            store.decideTeachingChange(check, preference, apply)
            assertEquals(emptyList<AppliedFigure>(), figures())
            assertEquals(request.id, (resource.state.value.value as LessonLoad.Ready).lesson.pendingChangeId)

            api.teachingDecision = { _, _ ->
                session.session = AuthenticatedSession("bia", "token-b", "local-b")
                resource.replace(LessonLoad.Ready(playable(emptyList())))
                TeachingChangeDecision(request.copy(status = TeachingChange.Status.APPLIED), figure)
            }
            store.decideTeachingChange(key, card, apply)
            assertEquals(emptyList<AppliedFigure>(), figures())
        }
}
