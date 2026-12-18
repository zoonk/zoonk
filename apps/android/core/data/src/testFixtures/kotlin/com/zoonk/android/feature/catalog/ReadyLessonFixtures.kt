package com.zoonk.android.feature.catalog

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ReadyLesson
import com.zoonk.api.models.ReadyLessons

/** The ready lessons the seed's English learners see first: a language's, an exam's and a course's. */
fun readyLessons(): List<ReadyLesson> =
    ApiJson
        .decodeFromString<ReadyLessons>(
            """
            {"lessons":[
             {"kind":"language","course":{"id":"5e1c9a4b-2f3d-4e5a-8b6c-7d8e9f0a1b2c","title":"Serbian","targetLanguage":"sr","languageFlag":"rs"},
              "lesson":{"id":"0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d","title":"Hello and goodbye"}},
             {"kind":"exam","course":{"id":"6f2d0b5c-3a4e-4f6b-9c7d-8e9f0a1b2c3d","title":"English Listening","targetLanguage":null,"languageFlag":null},
              "lesson":{"id":"1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e","title":"Reading a chart"}},
             {"kind":"learn","course":{"id":"7a3e1c6d-4b5f-4a7c-8d8e-9f0a1b2c3d4e","title":"Quantum physics from scratch","targetLanguage":null,"languageFlag":null},
              "lesson":{"id":"2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f","title":"A fraction is a division"}}
            ],"nextCursor":null}
            """.trimIndent(),
        ).lessons

/** The ready lessons the API answers, one page; each list it was asked for kept. */
class FakeReadyLessonApi(
    var lessons: List<ReadyLesson> = readyLessons(),
) : ReadyLessonApi {
    val asked = mutableListOf<ReadyLessonsKey>()

    override suspend fun page(
        session: AuthenticatedSession?,
        key: ReadyLessonsKey,
        cursor: String?,
    ): ReadyLessons {
        asked += key
        return ReadyLessons(lessons = lessons, nextCursor = null)
    }
}
