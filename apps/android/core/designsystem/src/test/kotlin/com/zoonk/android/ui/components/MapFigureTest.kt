package com.zoonk.android.ui.components

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.maps.FixtureBaseMaps
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Locale

@RunWith(AndroidJUnit4::class)
class MapFigureTest {
    @Test
    fun brazilCropsAboutSquareSoAQuestionKeepsItsLegendBesideIt() {
        val crop = mapCrop(FixtureBaseMaps.drawn("brazil-states"), MapVisualFixtures.literacy)

        assertTrue(crop.height / crop.width >= 0.85)
    }

    @Test
    fun theUnitedStatesCropWideSoItsLegendStaysUnderTheMap() {
        val crop = mapCrop(FixtureBaseMaps.drawn("usa-states"), MapVisualFixtures.timeZones)

        assertTrue(crop.height / crop.width < 0.85)
    }

    @Test
    fun aCropFramesOnlyTheListedCountriesNoCloserThanTheDrawingAllows() {
        val world = FixtureBaseMaps.drawn("world")
        val crop = mapCrop(world, map("world", "BR", "AR"))
        val brazil = world.regions.single { it.id == "BR" }.box

        assertTrue(crop.width < world.drawing.width / 2)
        assertTrue(crop.width >= world.drawing.width / world.drawing.maxZoom)
        assertTrue(crop.x <= brazil.x && crop.x + crop.width >= brazil.x + brazil.width)
    }

    @Test
    fun tappingTheShownRegionAgainClearsItAndAMissClearsToo() {
        assertEquals(MapPick.Region("BR-BA"), tapped("BR-BA", null))
        assertEquals(MapPick.Region("BR-SE"), tapped("BR-SE", MapPick.Region("BR-BA")))
        assertNull(tapped("BR-BA", MapPick.Region("BR-BA")))
        assertNull(tapped(null, MapPick.Class(1)))
    }

    @Test
    fun aClassListsItsRegionsByNameInTheContentsLanguage() {
        val entries =
            MapVisualFixtures.literacy
                .entries()
                .values
                .filter { it.classIndex == 1 }

        assertEquals(
            listOf(
                "Acre",
                "Amapá",
                "Amazonas",
                "Espírito Santo",
                "Goiás",
                "Mato Grosso",
                "Minas Gerais",
                "Pará",
                "Rondônia",
                "Roraima",
                "Tocantins",
            ),
            sortedEntries(entries, Locale.forLanguageTag("pt-BR")).map { it.region.name },
        )
    }

    private fun map(
        baseMapId: String,
        vararg ids: String,
    ) = LessonVisual.Map(
        title = "",
        baseMapId = baseMapId,
        scale = LessonVisual.Map.Scale.Categories,
        classes = listOf(LessonVisual.Map.Class("A", ids.map { LessonVisual.Map.Region(it, it) })),
    )
}
