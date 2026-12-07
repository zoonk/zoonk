package com.zoonk.android.ui.components

import com.zoonk.android.ui.components.LessonVisual.Map
import com.zoonk.android.ui.components.LessonVisual.Map.Class
import com.zoonk.android.ui.components.LessonVisual.Map.Region
import com.zoonk.android.ui.components.LessonVisual.Map.Scale

/** The shared map fixtures (`@zoonk/testing/fixtures/map-visuals`), in Portuguese, for the gallery and the renders. */
object MapVisualFixtures {
    /** Ranges with values on every state: four classes, the lowest first. */
    val literacy =
        Map(
            title = "Taxa de analfabetismo por estado, 2022 (15 anos ou mais)",
            baseMapId = "brazil-states",
            scale = Scale.Ranges,
            unit = "%",
            source = "IBGE, Censo 2022",
            sourceUrl = "https://sidra.ibge.gov.br/tabela/9543",
            classes =
                listOf(
                    Class(
                        "Até 5%",
                        listOf(
                            Region("BR-DF", "Distrito Federal", 2.8),
                            Region("BR-MS", "Mato Grosso do Sul", 4.8),
                            Region("BR-PR", "Paraná", 3.9),
                            Region("BR-RJ", "Rio de Janeiro", 2.9),
                            Region("BR-RS", "Rio Grande do Sul", 3.0),
                            Region("BR-SC", "Santa Catarina", 2.7),
                            Region("BR-SP", "São Paulo", 2.9),
                        ),
                        upTo = 5.0,
                    ),
                    Class(
                        "Mais de 5% a 10%",
                        listOf(
                            Region("BR-AC", "Acre", 9.9),
                            Region("BR-AP", "Amapá", 5.8),
                            Region("BR-AM", "Amazonas", 6.4),
                            Region("BR-ES", "Espírito Santo", 5.2),
                            Region("BR-GO", "Goiás", 5.3),
                            Region("BR-MT", "Mato Grosso", 5.8),
                            Region("BR-MG", "Minas Gerais", 5.4),
                            Region("BR-PA", "Pará", 8.0),
                            Region("BR-RO", "Rondônia", 5.9),
                            Region("BR-RR", "Roraima", 6.9),
                            Region("BR-TO", "Tocantins", 9.0),
                        ),
                        upTo = 10.0,
                    ),
                    Class(
                        "Mais de 10% a 15%",
                        listOf(
                            Region("BR-BA", "Bahia", 12.6),
                            Region("BR-CE", "Ceará", 14.1),
                            Region("BR-PE", "Pernambuco", 13.4),
                            Region("BR-RN", "Rio Grande do Norte", 14.5),
                            Region("BR-SE", "Sergipe", 13.6),
                        ),
                        upTo = 15.0,
                    ),
                    Class(
                        "Mais de 15%",
                        listOf(
                            Region("BR-AL", "Alagoas", 17.7),
                            Region("BR-MA", "Maranhão", 15.3),
                            Region("BR-PB", "Paraíba", 16.0),
                            Region("BR-PI", "Piauí", 17.2),
                        ),
                        upTo = null,
                    ),
                ),
        )

    /** Ordered ranges a source publishes without numbers. */
    val humanDevelopment =
        Map(
            title = "Faixa de IDH por estado, 2021",
            baseMapId = "brazil-states",
            scale = Scale.Ranges,
            unit = null,
            source = null,
            classes =
                listOf(
                    Class(
                        "Médio",
                        listOf(
                            Region("BR-AC", "Acre", null),
                            Region("BR-AL", "Alagoas", null),
                            Region("BR-BA", "Bahia", null),
                            Region("BR-MA", "Maranhão", null),
                            Region("BR-PA", "Pará", null),
                            Region("BR-PB", "Paraíba", null),
                            Region("BR-PI", "Piauí", null),
                            Region("BR-SE", "Sergipe", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Alto",
                        listOf(
                            Region("BR-AP", "Amapá", null),
                            Region("BR-AM", "Amazonas", null),
                            Region("BR-CE", "Ceará", null),
                            Region("BR-ES", "Espírito Santo", null),
                            Region("BR-GO", "Goiás", null),
                            Region("BR-MT", "Mato Grosso", null),
                            Region("BR-MS", "Mato Grosso do Sul", null),
                            Region("BR-MG", "Minas Gerais", null),
                            Region("BR-PR", "Paraná", null),
                            Region("BR-PE", "Pernambuco", null),
                            Region("BR-RJ", "Rio de Janeiro", null),
                            Region("BR-RN", "Rio Grande do Norte", null),
                            Region("BR-RS", "Rio Grande do Sul", null),
                            Region("BR-RO", "Rondônia", null),
                            Region("BR-RR", "Roraima", null),
                            Region("BR-SC", "Santa Catarina", null),
                            Region("BR-TO", "Tocantins", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Muito alto",
                        listOf(
                            Region("BR-DF", "Distrito Federal", null),
                            Region("BR-SP", "São Paulo", null),
                        ),
                        upTo = null,
                    ),
                ),
        )

    /** Six categories, one per series color, on a map with insets. */
    val timeZones =
        Map(
            title = "Fuso horário predominante por estado, EUA",
            baseMapId = "usa-states",
            scale = Scale.Categories,
            unit = null,
            source = null,
            classes =
                listOf(
                    Class(
                        "Leste",
                        listOf(
                            Region("US-CT", "Connecticut", null),
                            Region("US-DC", "Distrito de Colúmbia", null),
                            Region("US-DE", "Delaware", null),
                            Region("US-FL", "Flórida", null),
                            Region("US-GA", "Geórgia", null),
                            Region("US-IN", "Indiana", null),
                            Region("US-KY", "Kentucky", null),
                            Region("US-MA", "Massachusetts", null),
                            Region("US-MD", "Maryland", null),
                            Region("US-ME", "Maine", null),
                            Region("US-MI", "Michigan", null),
                            Region("US-NC", "Carolina do Norte", null),
                            Region("US-NH", "Nova Hampshire", null),
                            Region("US-NJ", "Nova Jersey", null),
                            Region("US-NY", "Nova York", null),
                            Region("US-OH", "Ohio", null),
                            Region("US-PA", "Pensilvânia", null),
                            Region("US-RI", "Rhode Island", null),
                            Region("US-SC", "Carolina do Sul", null),
                            Region("US-VA", "Virgínia", null),
                            Region("US-VT", "Vermont", null),
                            Region("US-WV", "Virgínia Ocidental", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Central",
                        listOf(
                            Region("US-AL", "Alabama", null),
                            Region("US-AR", "Arkansas", null),
                            Region("US-IA", "Iowa", null),
                            Region("US-IL", "Illinois", null),
                            Region("US-KS", "Kansas", null),
                            Region("US-LA", "Luisiana", null),
                            Region("US-MN", "Minnesota", null),
                            Region("US-MO", "Missouri", null),
                            Region("US-MS", "Mississippi", null),
                            Region("US-ND", "Dakota do Norte", null),
                            Region("US-NE", "Nebraska", null),
                            Region("US-OK", "Oklahoma", null),
                            Region("US-SD", "Dakota do Sul", null),
                            Region("US-TN", "Tennessee", null),
                            Region("US-TX", "Texas", null),
                            Region("US-WI", "Wisconsin", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Montanha",
                        listOf(
                            Region("US-AZ", "Arizona", null),
                            Region("US-CO", "Colorado", null),
                            Region("US-ID", "Idaho", null),
                            Region("US-MT", "Montana", null),
                            Region("US-NM", "Novo México", null),
                            Region("US-UT", "Utah", null),
                            Region("US-WY", "Wyoming", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Pacífico",
                        listOf(
                            Region("US-CA", "Califórnia", null),
                            Region("US-NV", "Nevada", null),
                            Region("US-OR", "Oregon", null),
                            Region("US-WA", "Washington", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Alasca",
                        listOf(
                            Region("US-AK", "Alasca", null),
                        ),
                        upTo = null,
                    ),
                    Class(
                        "Havaí-Aleutas",
                        listOf(
                            Region("US-HI", "Havaí", null),
                        ),
                        upTo = null,
                    ),
                ),
        )

    /** Brazil's five regions with values, two ranges (core's `brazilRegionsMapFixture`). */
    val brazilRegions =
        Map(
            title = "Analfabetismo de 15 anos ou mais, 2022",
            baseMapId = "brazil-regions",
            scale = Scale.Ranges,
            unit = "%",
            source = null,
            classes =
                listOf(
                    Class(
                        "Até 6%",
                        listOf(Region("BR-CO", "Centro-Oeste", 4.2), Region("BR-SE", "Sudeste", 2.9), Region("BR-S", "Sul", 2.8)),
                        upTo = 6.0,
                    ),
                    Class("Mais de 6%", listOf(Region("BR-NE", "Nordeste", 11.7), Region("BR-N", "Norte", 6.4)), upTo = null),
                ),
        )

    val all = listOf(literacy, humanDevelopment, timeZones, brazilRegions)
}
