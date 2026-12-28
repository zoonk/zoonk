package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandCourseProduct
import com.zoonk.api.models.BrandTopic
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Locale
import java.util.UUID

/** A company's courses found in the words someone types, as main's `find-courses.test.ts` finds them. */
class FindCoursesTest {
    private val business = BrandTopic(id("business"), "Business")

    private val price =
        course("Set your price without copying a competitor", lessons = listOf("Find what a cake costs you"), topic = business)
    private val orders = course("Order food without pointing at the menu")
    private val names = course("Remember names after one meeting")
    private val chain = course("Fix a chain", isHowTo = true)
    private val brakes = course("Set the brakes", isHowTo = true)
    private val gears = course("Tune the gears", isHowTo = true, product = "Rain Bike")
    private val fridge = course("Dein Kühlschrank macht das Brot trocken")
    private val songs = course("Learn a song's words")
    private val all = listOf(price, orders, names, chain, brakes, gears, fridge, songs)
    private val index = CourseIndex(all, listOf(business), Locale.ENGLISH)

    @Test
    fun aSentenceFindsTheCourseItsRareWordsAreAbout() {
        assertEquals(listOf(price), index.find("set a price for my cakes"))
        assertEquals(listOf(price), index.find("pri"))
        assertEquals(listOf(price), index.find("business"))
        assertEquals(listOf(fridge), index.find("kuhlschrank"))
        assertEquals(emptyList<BrandCourse>(), index.find("knitting"))
    }

    @Test
    fun aFinishedShortWordNeverFindsTheStartOfALongerOne() {
        assertEquals(listOf(orders), index.find("or"))
        assertEquals(emptyList<BrandCourse>(), index.find("or knitting"))
    }

    @Test
    fun topicsComeWithEnoughCoursesAndStartWithHowToUseEachProduct() {
        assertEquals(emptyList<CourseTopic>(), courseTopics(all.dropLast(1), listOf(business)))

        val topics = courseTopics(all, listOf(business, BrandTopic(id("empty"), "Empty")))
        assertEquals(listOf(CourseTopic.Start, CourseTopic.Named(business.id, "Business")), topics)
        assertEquals(topics[1], topics.at("business"))
        assertEquals(CourseTopic.Start, topics.at("start"))
        assertEquals(listOf(price), all.inTopic(topics[1]))
        assertEquals(
            listOf("Bikes" to 1, "Bikes" to 2, "Rain Bike" to 1),
            all.inTopic(CourseTopic.Start).numbered().map { it.group to it.step },
        )
    }

    private fun course(
        title: String,
        lessons: List<String> = emptyList(),
        topic: BrandTopic? = null,
        isHowTo: Boolean = false,
        product: String = "Bikes",
    ) = BrandCourse(
        byZoonk = false,
        id = id(title),
        imageUrl = null,
        isHowTo = isHowTo,
        lessonCount = lessons.size.toLong(),
        lessons = lessons,
        line = "",
        product = BrandCourseProduct(id(product), product, product),
        slug = title,
        title = title,
        topicId = topic?.id,
    )

    private fun id(name: String): UUID = UUID.nameUUIDFromBytes(name.toByteArray())
}
