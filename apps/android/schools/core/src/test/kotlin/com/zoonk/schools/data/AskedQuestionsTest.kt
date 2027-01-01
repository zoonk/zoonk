package com.zoonk.schools.data

import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.TestQuestion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AskedQuestionsTest {
    /** Read with no voice, it would be words in front of a child who can't read them. */
    @Test
    fun `a question that's heard keeps its voice and its pictures, and a test says no reason`() {
        val picture = { name: String -> """{"alt":"$name","height":384,"url":"https://a.test/$name.webp","width":384}""" }
        val answer = { name: String ->
            """{"audioUrl":"https://a.test/$name.mp3","picture":${picture(name)},"reasonAudioUrl":null}"""
        }
        val heard =
            ApiJson
                .decodeFromString<TestQuestion>(
                    """{"context":null,"image":null,"visual":null,"citation":null,"entry":null,"format":"multipleChoice",
                    "heard":{"answers":[${answer("duck")},${answer("chair")}],"audioUrl":"https://a.test/ask.mp3",
                    "count":[{"audioUrl":"https://a.test/one.mp3","height":0.5,"left":0.1,"text":"one","top":0.2,"width":0.3}],
                    "words":"3"},"key":null,"left":null,"options":["a duck","a chair"],"points":1,"question":"Which one swims?",
                    "questionId":"00000000-0000-4000-8000-000000000001","right":null,"select":null,"set":null,"skillId":null,
                    "unit":null,"own":null,"saidAt":null}""",
                ).asQuestion()
                .heard!!

        assertEquals("https://a.test/ask.mp3", heard.audioUrl)
        assertEquals(listOf("https://a.test/duck.webp", "https://a.test/chair.webp"), heard.answers.map { it.picture.url })
        assertEquals(listOf("https://a.test/duck.mp3", "https://a.test/chair.mp3"), heard.answers.map { it.audioUrl })
        assertNull(heard.answers.first().reasonAudioUrl)
        assertEquals("one", heard.count.single().text)
        assertEquals("3", heard.words)
    }
}
