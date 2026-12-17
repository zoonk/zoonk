package com.zoonk.android.feature.goalcontent

import com.zoonk.api.ApiJson
import com.zoonk.api.models.PathGoalChapter
import java.util.Locale

const val GOAL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01"

/** A chapter id per position, so a fixture's links say which chapter they open. */
fun chapterId(position: Int) = "c0000000-0000-4000-8000-%012d".format(Locale.ROOT, position)

internal fun lessonId(position: Int) = "10000000-0000-4000-8000-%012d".format(Locale.ROOT, position)

fun chapter(
    position: Int,
    title: String,
    state: String = "upcoming",
    done: Int = 0,
    total: Int = 4,
    known: Boolean = false,
    writing: Boolean = false,
    far: Boolean = false,
    plannedLessons: Int? = null,
    nextDate: String? = null,
    skillId: String? = null,
) = """
    {"chapterId":${if (writing) "null" else "\"${chapterId(position)}\""},"far":$far,"known":$known,
     "lessonsDone":$done,"lessonsTotal":$total,"nextDate":${nextDate?.let { "\"$it\"" } ?: "null"},
     "plannedLessons":${plannedLessons ?: "null"},"position":$position,"skillId":${skillId?.let { "\"$it\"" } ?: "null"},
     "state":"$state","title":"$title","writing":$writing}
    """.trimIndent()

fun goalChapter(): PathGoalChapter =
    ApiJson.decodeFromString(
        """
        {"chapter":{"chapterId":"${chapterId(3)}","level":"beginner","position":3,"state":"current",
          "subject":{"key":"natural-sciences","name":"Natural sciences"},"title":"Waves and sound"},
         "closers":[{"afterLessonId":"${lessonId(2)}","kind":"practice","state":"done"},
          {"afterLessonId":"${lessonId(5)}","kind":"trickster","state":"todo"}],
         "counts":{"fading":1,"learning":1,"mastered":1,"new":1,"solid":0,"total":4},
         "goal":{"id":"$GOAL","kind":"exam","title":"Pass ENEM","displayName":"Pass ENEM"},
         "lessons":[${lesson(1, "What a wave carries", "done")},${lesson(2, "Frequency and pitch", "done", minutes = 8)},
          ${lesson(3, "Echoes and resonance", "next")},${lesson(4, "The Doppler effect", "upcoming")},
          ${lesson(5, "Light as a wave", "upcoming", minutes = 0)}],
         "mistakes":{"open":3},
         "nextChapterId":null,
         "skills":[
          {"description":null,"fading":false,"name":"Describe a wave by its amplitude and wavelength","prerequisiteIds":[],"retrievability":0.9,"skillId":"50000000-0000-4000-8000-000000000001","state":"mastered"},
          {"description":null,"fading":true,"name":"Relate frequency to pitch","prerequisiteIds":[],"retrievability":0.4,"skillId":"50000000-0000-4000-8000-000000000002","state":"learning"},
          {"description":null,"fading":false,"name":"Explain an echo","prerequisiteIds":[],"retrievability":null,"skillId":"50000000-0000-4000-8000-000000000003","state":"new"}],
         "summaries":[{"ideas":["A wave carries **energy**, not matter.","Speed is $\\lambda f$."],"lessonId":"${lessonId(
            1,
        )}","title":"What a wave carries"}],
         "testOut":{"available":true}}
        """.trimIndent(),
    )

fun lesson(
    position: Int,
    title: String,
    state: String,
    minutes: Int = 6,
    plan: String = "planned",
    goalConnection: String? = null,
) = """{"goalConnection":${goalConnection?.let { "\"$it\"" } ?: "null"},"lessonId":"${lessonId(
    position,
)}","minutes":$minutes,"plan":"$plan","skillIds":[],"state":"$state","title":"$title","written":true}"""
