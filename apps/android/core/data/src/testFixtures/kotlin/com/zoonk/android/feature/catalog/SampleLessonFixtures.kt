package com.zoonk.android.feature.catalog

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SampleLesson
import com.zoonk.api.models.SampleLessons

/** The three lessons to try the seed's English learners see: a language's, an exam's and a course's. */
fun sampleLessons(): List<SampleLesson> =
    ApiJson
        .decodeFromString<SampleLessons>(
            """
            {"lessons":[
             {"kind":"language","course":{"id":"5e1c9a4b-2f3d-4e5a-8b6c-7d8e9f0a1b2c","title":"Serbian","targetLanguage":"sr","languageFlag":"rs"},
              "lesson":{"id":"0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d","title":"Hello and goodbye","minutes":3}},
             {"kind":"exam","course":{"id":"6f2d0b5c-3a4e-4f6b-9c7d-8e9f0a1b2c3d","title":"English Listening","targetLanguage":null,"languageFlag":null},
              "lesson":{"id":"1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e","title":"Reading a chart","minutes":4}},
             {"kind":"learn","course":{"id":"7a3e1c6d-4b5f-4a7c-8d8e-9f0a1b2c3d4e","title":"Quantum physics from scratch","targetLanguage":null,"languageFlag":null},
              "lesson":{"id":"2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f","title":"A fraction is a division","minutes":3}}
            ]}
            """.trimIndent(),
        ).lessons

/** The lessons to try the API answers: [lessons] for anyone, [goalLessons] for a goal's wait, each goal it was asked for kept. */
class FakeSampleLessonApi(
    var lessons: List<SampleLesson> = sampleLessons(),
    var goalLessons: List<SampleLesson> = sampleLessons(),
) : SampleLessonApi {
    val askedGoals = mutableListOf<GoalSampleLessonsKey>()

    override suspend fun lessons(language: String) = lessons

    override suspend fun goalLessons(
        session: AuthenticatedSession,
        key: GoalSampleLessonsKey,
    ): List<SampleLesson> {
        askedGoals += key
        return goalLessons
    }
}
