package com.zoonk.api

import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.NextLevelOffer
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File

class GoalNextCompatibilityTest {
    @Test
    fun readsWhatComesNext() {
        val fixtures = File(System.getProperty("zoonk.goalNextFixtures").orEmpty())
        ApiJson.parseToJsonElement(fixtures.readText()).jsonObject.forEach { (name, response) ->
            when (val next = ApiJson.decodeFromJsonElement<GoalNext>(response)) {
                is GoalNext.GoalNextStudyValue -> {
                    val keys =
                        next.value.block.stops
                            .map { it.key } +
                            listOfNotNull(next.value.review?.key, next.value.datedMock?.key, next.value.mistakes?.key)
                    assertTrue(name, next.value.nextKey in keys)
                }

                is GoalNext.GoalNextPreparingValue -> {
                    assertTrue(name, name.startsWith("preparing") || name == "dated-mock-preparing")
                }

                is GoalNext.GoalNextFinishedValue -> {
                    assertEquals(name, name in setOf("finished", "finished-fights-left", "dated-mock-finished"), next.value.offer == null)
                    assertTrue(name, next.value.offer !is NextLevelOffer.NextLevelOfferUnknownValue)
                }

                is GoalNext.GoalNextUnknownValue -> {
                    fail("$name decoded as a status this app doesn't know")
                }
            }
        }
    }
}
