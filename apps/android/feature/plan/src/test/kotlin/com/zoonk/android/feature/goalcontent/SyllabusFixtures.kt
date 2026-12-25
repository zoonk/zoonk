package com.zoonk.android.feature.goalcontent

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AreaPractice
import com.zoonk.api.models.AreaPracticeInput
import com.zoonk.api.models.PathGoalChapter
import java.util.UUID

const val SESSION = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a03"

const val BLOCK = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a04"

private fun practiceBlock(): AreaPractice =
    ApiJson.decodeFromString(
        """
        {"sessionId":"$SESSION","block":{"answered":0,"brainPower":0,"areas": [], "topics": [], "canTestOut":false,"capsules":[],"estimatedBrainPower":10,
          "estimatedMinutes":5,"extra":true,"fullReview":false,"id":"$BLOCK","kind":"practice","lessonId":null,
          "mistakesOnly":false,"netScored":false,"oftenTested":false,"position":3,"questions":8,"refresh":false,"reinforcement":false,
          "opensInPlayer":false,"preparing":false,"screen":"session","status":"active","weakest":false}}
        """.trimIndent(),
    )

class FakeGoalContentApi : GoalContentApi {
    var chapters = 0
    var practice: suspend () -> AreaPractice = { practiceBlock() }
    val practiced = mutableListOf<AreaPracticeInput>()

    override suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): PathGoalChapter {
        chapters++
        return goalChapter()
    }

    override suspend fun changeLessons(
        session: AuthenticatedSession,
        key: ChapterKey,
        quote: String,
    ) {
        error("Unexpected plan change")
    }

    override suspend fun practiceArea(
        session: AuthenticatedSession,
        goalId: UUID,
        input: AreaPracticeInput,
    ): AreaPractice {
        practiced += input
        return practice()
    }
}
