#if DEBUG
  import Foundation

  /// Thematic maps in Portuguese for the component gallery and the tests: ranges with values on
  /// `brazil-states`, unnumbered ranges on a country map, categories on `usa-states` and ranges on
  /// `brazil-regions`. Values are plausible, not checked.
  enum DebugLessonMaps {
    static let literacy = map(
      #"""
      {
        "kind": "map",
        "title": "Taxa de analfabetismo por estado, 2022 (15 anos ou mais)",
        "baseMapId": "brazil-states",
        "scale": "ranges",
        "unit": "%",
        "source": "IBGE, Censo 2022",
        "sourceUrl": "https://sidra.ibge.gov.br/tabela/9543",
        "classes": [
          {"label": "Até 5%", "upTo": 5, "regions": [
            {"id": "BR-MS", "name": "Mato Grosso do Sul", "value": 4.8},
            {"id": "BR-PR", "name": "Paraná", "value": 3.9},
            {"id": "BR-RS", "name": "Rio Grande do Sul", "value": 3},
            {"id": "BR-SP", "name": "São Paulo", "value": 2.9},
            {"id": "BR-RJ", "name": "Rio de Janeiro", "value": 2.9},
            {"id": "BR-DF", "name": "Distrito Federal", "value": 2.8},
            {"id": "BR-SC", "name": "Santa Catarina", "value": 2.7}
          ]},
          {"label": "Mais de 5% a 10%", "upTo": 10, "regions": [
            {"id": "BR-AC", "name": "Acre", "value": 9.9},
            {"id": "BR-TO", "name": "Tocantins", "value": 9},
            {"id": "BR-PA", "name": "Pará", "value": 8},
            {"id": "BR-RR", "name": "Roraima", "value": 6.9},
            {"id": "BR-AM", "name": "Amazonas", "value": 6.4},
            {"id": "BR-RO", "name": "Rondônia", "value": 5.9},
            {"id": "BR-AP", "name": "Amapá", "value": 5.8},
            {"id": "BR-MT", "name": "Mato Grosso", "value": 5.8},
            {"id": "BR-MG", "name": "Minas Gerais", "value": 5.4},
            {"id": "BR-GO", "name": "Goiás", "value": 5.3},
            {"id": "BR-ES", "name": "Espírito Santo", "value": 5.2}
          ]},
          {"label": "Mais de 10% a 15%", "upTo": 15, "regions": [
            {"id": "BR-RN", "name": "Rio Grande do Norte", "value": 14.5},
            {"id": "BR-CE", "name": "Ceará", "value": 14.1},
            {"id": "BR-SE", "name": "Sergipe", "value": 13.6},
            {"id": "BR-PE", "name": "Pernambuco", "value": 13.4},
            {"id": "BR-BA", "name": "Bahia", "value": 12.6}
          ]},
          {"label": "Mais de 15%", "upTo": null, "regions": [
            {"id": "BR-AL", "name": "Alagoas", "value": 17.7},
            {"id": "BR-PI", "name": "Piauí", "value": 17.2},
            {"id": "BR-PB", "name": "Paraíba", "value": 16},
            {"id": "BR-MA", "name": "Maranhão", "value": 15.3}
          ]}
        ]
      }
      """#)

    static let humanDevelopment = map(
      #"""
      {
        "kind": "map",
        "title": "Desenvolvimento humano na América do Sul, 2022",
        "baseMapId": "americas",
        "scale": "ranges",
        "unit": null,
        "source": null,
        "sourceUrl": null,
        "classes": [
          {"label": "Médio", "upTo": null, "regions": [
            {"id": "BO", "name": "Bolívia", "value": null},
            {"id": "VE", "name": "Venezuela", "value": null}
          ]},
          {"label": "Alto", "upTo": null, "regions": [
            {"id": "BR", "name": "Brasil", "value": null},
            {"id": "CO", "name": "Colômbia", "value": null},
            {"id": "EC", "name": "Equador", "value": null},
            {"id": "PE", "name": "Peru", "value": null},
            {"id": "PY", "name": "Paraguai", "value": null},
            {"id": "SR", "name": "Suriname", "value": null},
            {"id": "GY", "name": "Guiana", "value": null}
          ]},
          {"label": "Muito alto", "upTo": null, "regions": [
            {"id": "AR", "name": "Argentina", "value": null},
            {"id": "CL", "name": "Chile", "value": null},
            {"id": "UY", "name": "Uruguai", "value": null}
          ]}
        ]
      }
      """#)

    static let timeZones = map(
      #"""
      {
        "kind": "map",
        "title": "Fuso horário predominante por estado, EUA",
        "baseMapId": "usa-states",
        "scale": "categories",
        "unit": null,
        "source": null,
        "sourceUrl": null,
        "classes": [
          {"label": "Leste", "upTo": null, "regions": [
            {"id": "US-CT", "name": "Connecticut", "value": null},
            {"id": "US-DE", "name": "Delaware", "value": null},
            {"id": "US-DC", "name": "Distrito de Colúmbia", "value": null},
            {"id": "US-FL", "name": "Flórida", "value": null},
            {"id": "US-GA", "name": "Geórgia", "value": null},
            {"id": "US-IN", "name": "Indiana", "value": null},
            {"id": "US-KY", "name": "Kentucky", "value": null},
            {"id": "US-ME", "name": "Maine", "value": null},
            {"id": "US-MD", "name": "Maryland", "value": null},
            {"id": "US-MA", "name": "Massachusetts", "value": null},
            {"id": "US-MI", "name": "Michigan", "value": null},
            {"id": "US-NH", "name": "Nova Hampshire", "value": null},
            {"id": "US-NJ", "name": "Nova Jersey", "value": null},
            {"id": "US-NY", "name": "Nova York", "value": null},
            {"id": "US-NC", "name": "Carolina do Norte", "value": null},
            {"id": "US-OH", "name": "Ohio", "value": null},
            {"id": "US-PA", "name": "Pensilvânia", "value": null},
            {"id": "US-RI", "name": "Rhode Island", "value": null},
            {"id": "US-SC", "name": "Carolina do Sul", "value": null},
            {"id": "US-VT", "name": "Vermont", "value": null},
            {"id": "US-VA", "name": "Virgínia", "value": null},
            {"id": "US-WV", "name": "Virgínia Ocidental", "value": null}
          ]},
          {"label": "Central", "upTo": null, "regions": [
            {"id": "US-AL", "name": "Alabama", "value": null},
            {"id": "US-AR", "name": "Arkansas", "value": null},
            {"id": "US-IL", "name": "Illinois", "value": null},
            {"id": "US-IA", "name": "Iowa", "value": null},
            {"id": "US-KS", "name": "Kansas", "value": null},
            {"id": "US-LA", "name": "Luisiana", "value": null},
            {"id": "US-MN", "name": "Minnesota", "value": null},
            {"id": "US-MS", "name": "Mississippi", "value": null},
            {"id": "US-MO", "name": "Missouri", "value": null},
            {"id": "US-NE", "name": "Nebraska", "value": null},
            {"id": "US-ND", "name": "Dakota do Norte", "value": null},
            {"id": "US-OK", "name": "Oklahoma", "value": null},
            {"id": "US-SD", "name": "Dakota do Sul", "value": null},
            {"id": "US-TN", "name": "Tennessee", "value": null},
            {"id": "US-TX", "name": "Texas", "value": null},
            {"id": "US-WI", "name": "Wisconsin", "value": null}
          ]},
          {"label": "Montanha", "upTo": null, "regions": [
            {"id": "US-AZ", "name": "Arizona", "value": null},
            {"id": "US-CO", "name": "Colorado", "value": null},
            {"id": "US-ID", "name": "Idaho", "value": null},
            {"id": "US-MT", "name": "Montana", "value": null},
            {"id": "US-NM", "name": "Novo México", "value": null},
            {"id": "US-UT", "name": "Utah", "value": null},
            {"id": "US-WY", "name": "Wyoming", "value": null}
          ]},
          {"label": "Pacífico", "upTo": null, "regions": [
            {"id": "US-CA", "name": "Califórnia", "value": null},
            {"id": "US-NV", "name": "Nevada", "value": null},
            {"id": "US-OR", "name": "Oregon", "value": null},
            {"id": "US-WA", "name": "Washington", "value": null}
          ]},
          {"label": "Alasca", "upTo": null, "regions": [
            {"id": "US-AK", "name": "Alasca", "value": null}
          ]},
          {"label": "Havaí-Aleutas", "upTo": null, "regions": [
            {"id": "US-HI", "name": "Havaí", "value": null}
          ]}
        ]
      }
      """#)

    /// The shared `brazilRegionsMapFixture` in `packages/testing`.
    static let literacyByRegion = map(
      #"""
      {
        "kind": "map",
        "title": "Analfabetismo de 15 anos ou mais, 2022",
        "baseMapId": "brazil-regions",
        "scale": "ranges",
        "unit": "%",
        "source": null,
        "sourceUrl": null,
        "classes": [
          {"label": "Até 6%", "upTo": 6, "regions": [
            {"id": "BR-CO", "name": "Centro-Oeste", "value": 4.2},
            {"id": "BR-SE", "name": "Sudeste", "value": 2.9},
            {"id": "BR-S", "name": "Sul", "value": 2.8}
          ]},
          {"label": "Mais de 6%", "upTo": null, "regions": [
            {"id": "BR-NE", "name": "Nordeste", "value": 11.7},
            {"id": "BR-N", "name": "Norte", "value": 6.4}
          ]}
        ]
      }
      """#)

    static let all = [literacy, humanDevelopment, timeZones, literacyByRegion]

    private static func map(_ json: String) -> LessonMapVisual {
      do {
        guard
          case .map(let map) = try JSONDecoder().decode(LessonVisual.self, from: Data(json.utf8))
        else {
          preconditionFailure("Not a map")
        }

        return map
      } catch {
        preconditionFailure("A gallery map didn't decode: \(error)")
      }
    }
  }
#endif
