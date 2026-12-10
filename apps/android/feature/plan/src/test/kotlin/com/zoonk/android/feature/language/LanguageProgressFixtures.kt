package com.zoonk.android.feature.language

import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageProgress

private const val LANGUAGE_GOAL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01"

/** Reading and listening rose a level since the learner started; two units done, two ahead. */
internal fun languageProgress(
    level: String? = "B1",
    targetDate: String? = "2027-06-30",
    speakingMock: String? = null,
): LanguageProgress =
    ApiJson.decodeFromString(
        """
        {"canDo":[{"done":true,"text":"Order food and drinks","unitTitle":"At the café"},
          {"done":true,"text":"Talk about my weekend","unitTitle":"Free time"},
          {"done":false,"text":"Describe where I live","unitTitle":"Home"},
          {"done":false,"text":"Plan a trip with a friend","unitTitle":"Travel"}],
         "goal":{"id":"$LANGUAGE_GOAL","targetDate":${targetDate?.let {
            "\"$it\""
        }},"targetLanguage":"es","title":"Spanish","displayName":"Spanish"},
         "level":${level?.let { "{\"label\":\"$it\",\"target\":\"B2\"}" }},
         "levels":[{"label":"B1+","score":2.5,"skill":"reading","startLabel":"A2+","trend":"up"},
          {"label":"B1","score":2,"skill":"listening","startLabel":"A2","trend":"up"},
          {"label":"A2+","score":1.5,"skill":"speaking","startLabel":"A2+","trend":"same"},
          {"label":"A2","score":1,"skill":"writing","startLabel":"A2+","trend":"down"}],
         "speaking":null,"speakingMock":${speakingMock?.let { "\"$it\"" }},"speakingMockPaused":false,"target":{"label":"B2","score":3}}
        """.trimIndent(),
    )

/** No level yet, as before the level test, and no unit done. */
internal fun languageProgressNotYet(): LanguageProgress =
    languageProgress(level = null).let { progress ->
        progress.copy(levels = emptyList(), canDo = progress.canDo.map { it.copy(done = false) })
    }
