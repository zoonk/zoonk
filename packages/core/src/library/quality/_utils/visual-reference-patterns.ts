import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

export const VISUAL_KINDS = ["chart", "image", "map", "panels", "table", "timeline"] as const;

export type VisualKind = (typeof VISUAL_KINDS)[number];

type VisualPatterns = Readonly<Record<VisualKind, readonly RegExp[]>>;

const EN_PATTERNS: VisualPatterns = {
  chart: [
    / (?:the|this|that) (?:graph|(?:bar|line) (?:chart|graph)) /u,
    / (?:this|that) (?:chart (?!of accounts )|plot (?!of land ))/u,
    / (?:in|on|from|look at|read) the plot (?!of land )/u,
    / (?:look at|read) the chart (?!of accounts )/u,
    / the (?:chart|plot) (?:below|above|shows) /u,
  ],
  image: [
    / (?:in|on) the (?:picture|photo|illustration|cartoon|drawing|diagram|infographic|flowchart|schematic)s? /u,
    / the (?:image|picture|photo|figure|illustration|diagram|infographic|flowchart) (?:below|above|shows) /u,
    / (?:look at|see|in) the (?:image|figure) (?:below|above) /u,
    / look at the (?:image|picture|photo|figure|diagram|infographic|flowchart) /u,
    / (?:image|picture|figure|photo) [0-9]+ /u,
  ],
  map: [/ the map (?:below|above|shows) /u, / look at the map /u],
  panels: [
    / drawing [0-9]+ /u,
    / (?:chart|graph) [2-9] /u,
    / the (?:two|three) (?:pictures|drawings) /u,
  ],
  table: [/ (?:in|from) the table /u, / the table (?:below|above|shows) /u, / a table shows /u],
  timeline: [/ (?:on|in) the timeline /u, / the timeline (?:below|above|shows) /u],
};

const PATTERNS: Readonly<Record<SupportedLocale, VisualPatterns>> = {
  de: {
    chart: [
      / (?:im|auf dem|dieses|diesem|jenes|jenem) (?:diagramm|schaubild) /u,
      / das diagramm (?:unten|zeigt) /u,
    ],
    image: [
      / (?:auf|in) dem (?:bild|foto|schema) /u,
      / (?:auf|in) den bildern /u,
      / (?:auf|in) der (?:skizze|infografik|abbildung) /u,
      / im schema /u,
      / bild [0-9]+ /u,
    ],
    map: [/ (?:auf|in) der karte /u],
    panels: [],
    table: [/ (?:in|aus) der tabelle /u, / die tabelle (?:unten|zeigt) /u],
    timeline: [/ (?:auf dem|am) zeitstrahl /u],
  },
  en: EN_PATTERNS,
  es: {
    chart: [/ (?:el|este|ese) grafico /u, / (?:la|esta|esa) grafica /u, / en el diagrama /u],
    image: [
      / en (?:la|las) (?:imagen|imagenes|foto|fotos|ilustracion|vineta|figura|infografia) /u,
      / (?:observa|mira) (?:la|las) (?:imagen|imagenes|foto|figura) /u,
      / (?:observa|mira) el (?:diagrama|esquema) /u,
      / en el (?:dibujo|diagrama|esquema) /u,
      / el (?:diagrama|esquema) (?:muestra|siguiente|de abajo) /u,
      / imagen [0-9]+ /u,
    ],
    map: [
      / (?:observa|mira) el mapa /u,
      / en el mapa /u,
      / el mapa (?:muestra|siguiente|de abajo) /u,
    ],
    panels: [
      / dibujo [0-9]+ /u,
      / grafico [2-9] /u,
      / (?:los|las) (?:dos|tres) (?:imagenes|dibujos) /u,
    ],
    table: [/ en la tabla /u, / la tabla (?:muestra|siguiente|de abajo) /u],
    timeline: [/ en la linea de tiempo /u, / la linea de tiempo (?:muestra|siguiente) /u],
  },
  fr: {
    chart: [/ (?:le|ce) graphique /u, / (?:(?:dans|sur) le|ce) diagramme /u],
    image: [
      / (?:sur|dans) (?:l image|la photo|l illustration|la figure|les images|le schema|l infographie) /u,
      / l image (?:ci dessous|ci dessus|montre) /u,
      / image [0-9]+ /u,
    ],
    map: [/ (?:sur )?la carte (?:ci dessous|ci dessus|montre) /u],
    panels: [],
    table: [/ dans le tableau /u, / le tableau (?:ci dessous|suivant|montre) /u],
    timeline: [/ sur la frise /u],
  },
  it: {
    chart: [
      / (?:nel|sul|dal|questo|quel) grafico /u,
      / il grafico (?:qui sotto|sotto|seguente|mostra) /u,
    ],
    image: [
      / (?:nell|nella|sull|sulla|dall|dalla) (?:immagine|immagini|foto|illustrazione|vignetta|infografica) /u,
      / (?:nella|sulla|dalla) figura (?!(?:retorica|retoriche|professionale|chiave|del|della|dello|dei|degli|delle|di) )/u,
      / (?:nel|sul|dal) (?:disegno|diagramma) (?!di legge )/u,
      / (?:nello|sullo|dallo) schema /u,
      / (?:osserva|guarda) (?:l|la|le|il|lo) (?:immagine|immagini|foto|figura|diagramma|schema) /u,
      / (?:l immagine|la figura|la foto|lo schema) (?:qui sotto|sotto|seguente|mostra) /u,
      / (?:immagine|figura|foto) [0-9]+ /u,
    ],
    map: [
      / (?:nella|sulla|dalla) (?:mappa|cartina) /u,
      / (?:osserva|guarda) (?:la|le) (?:mappa|cartina) /u,
      / la (?:mappa|cartina) (?:qui sotto|sotto|seguente|mostra) /u,
    ],
    panels: [
      / disegno [0-9]+ /u,
      / grafico [2-9] /u,
      / (?:le|i) (?:due|tre) (?:immagini|disegni) /u,
    ],
    table: [/ (?:nella|dalla) tabella /u, / la tabella (?:qui sotto|sotto|seguente|mostra) /u],
    timeline: [/ (?:sulla|nella) linea del tempo /u],
  },
  ja: {
    chart: [
      /(?:(?:下|上|次|左|右)の|この|その|あの)(?:グラフ|図表)/u,
      /グラフ(?:を見|から|によると|が示)/u,
    ],
    image: [
      /(?:下|上|次|左|右)の(?:図|絵|写真|イラスト|画像)/u,
      /(?:図|写真|イラスト)[0-9０-９]+(?![0-9０-９]*[枚点])/u,
      /(?:絵|写真|イラスト|画像)を見(?:てください|てみましょう|てみて)/u,
    ],
    map: [/(?:下|上|次|左|右)の地図/u, /地図を見(?:てください|てみましょう|てみて)/u],
    panels: [/(?:2|3|２|３|二|三)つの(?:図(?!形)|絵|写真|イラスト)/u],
    table: [/(?:下|上|次|左|右)の表(?!\p{Script=Han})/u, /この表(?:を|から|では|に|の)/u],
    timeline: [/年表(?![彰明示])/u, /(?:下|上|次|左|右)の(?:年表|タイムライン)/u],
  },
  ko: {
    chart: [/ (?:(?:아래|위|다음)의?|이|그|저) (?:그래프|도표)/u, / 그래프(?:에서|를 보|가 보여)/u],
    image: [
      / (?:아래|위|다음)의? (?:그림|사진|이미지|삽화|도식|인포그래픽)/u,
      / (?:그림|사진) ?[0-9]+ /u,
      / (?:그림|사진)(?:을|를) (?:보세요|봐요|봅시다|살펴보세요|살펴봐요)/u,
    ],
    map: [/ (?:아래|위|다음)의? 지도/u, / 지도를 (?:보세요|봐요|봅시다|살펴보세요|살펴봐요)/u],
    panels: [/ (?:두|세) (?:그림|사진|그래프)/u],
    table: [/ (?:아래|위|다음)의? 표(?: |를|에|의|는|와|로)/u, / 표에서/u, / 표 ?[0-9]+ /u],
    timeline: [/ 연표/u, / (?:아래|위|다음)의? 타임라인/u],
  },
  pl: {
    chart: [
      / na (?:wykresie|diagramie) /u,
      / wykres (?:ponizej|powyzej|pokazuje) /u,
      / (?:ten wykres|tym wykres(?:ie|em)|tego wykresu|temu wykresowi) /u,
    ],
    image: [
      / na (?:rysunku|zdjeciu|ilustracji|obrazku|schemacie|infografice) /u,
      / (?:spojrz|popatrz) na (?:rysunek|zdjecie|ilustracje|obrazek|schemat) /u,
      / (?:rysunek|zdjecie|ilustracja|obrazek|schemat) (?:ponizej|powyzej|pokazuje) /u,
      / (?:rysunek|ilustracja|zdjecie) [0-9]+ /u,
    ],
    map: [/ na mapie /u, / (?:spojrz|popatrz) na mape /u, / mapa (?:ponizej|powyzej|pokazuje) /u],
    panels: [/ wykres [2-9] /u, / (?:dwa|trzy) (?:rysunki|obrazki|wykresy) /u],
    table: [/ (?:w|z) tabeli /u, / tabela (?:ponizej|powyzej|pokazuje) /u],
    timeline: [/ na osi czasu /u],
  },
  pt: {
    chart: [
      / n[ao]s? graficos? /u,
      / (?:o|um) grafico (?:abaixo|acima|a seguir|ao lado|mostra) /u,
      / [dn]?(?:este|esse|aquele) grafico /u,
    ],
    image: [
      / [nd][ao]s? (?:imagem|imagens|ilustracao|ilustracoes|charges?) (?!ao vivo )/u,
      /^ nas? (?:fotos?|fotografias?|tirinhas?) (?!aparece)/mu,
      / (?:ve|vemos|observa|observe|veja|olhe|repare) nas? (?:fotos?|fotografias?|tirinhas?) /u,
      / na figura (?!de linguagem)/u,
      /^ (?:o que|quem|qual|quais|quant[oa]s?) .* (?:nas? (?:fotos?|fotografias?|tirinhas?) |nos? desenhos? (?!animad))/mu,
      / (?:observe|veja|olhe|repare|ve|vemos) nos? desenhos? (?!animad)/u,
      / nos? desenhos? (?:qual|quais|onde|quant[oa]s?|quem) /u,
      / n[ao]s? (?:diagramas?|infograficos?|fluxogramas?|organogramas?|croquis?) /u,
      / (?:observe|veja|olhe) (?:a|as|o|os) (?:imagem|imagens|figuras?|fotos?|fotografias?|tirinhas?|ilustracao|desenho|diagramas?|esquemas?|infograficos?|fluxogramas?) /u,
      / (?:imagem|figura|foto|fotografia|tirinha|desenho|diagrama|esquema|infografico|fluxograma) (?:abaixo|acima|a seguir|ao lado) /u,
      /^ (?:a|esta|essa|o|este|esse) (?:imagem|figura|foto|desenho|diagrama|esquema|infografico|fluxograma) mostra /mu,
      / (?:imagem|figura|foto) (?:[0-9]+|i|ii|iii|iv) /u,
    ],
    map: [
      / n[ao]s? mapas? /u,
      / (?:observe|veja|olhe) (?:o|os) mapas? /u,
      / (?:o|este|esse) mapa (?:abaixo|acima|a seguir|ao lado|mostra) /u,
    ],
    panels: [
      / (?:observe|veja|olhe) (?:as|os) (?:dois|duas|tres)? ?(?:desenhos|graficos|imagens|figuras) /u,
      / (?:dois|duas|tres) (?:desenhos|imagens|figuras) (?:abaixo|acima|a seguir|ao lado) /u,
      / desenho (?:[0-9]+|i|ii|iii|iv) /u,
      / grafico [2-9] /u,
    ],
    table: [
      /^ nas? tabelas? (?!periodica)/mu,
      / (?:consulte|observe|veja|leia|use|procure|encontre|busque) (?:a|as|na|nas) tabelas? (?!periodica)/u,
      / (?:a|na|esta|essa|uma) tabela (?:abaixo|acima|a seguir|ao lado|mostra) /u,
      /^ (?:o que|quem|qual|quais|quant[oa]s?) .* nas? tabelas? (?!periodica)/mu,
      / n?o quadro (?:abaixo|acima|a seguir|ao lado) /u,
    ],
    timeline: [/ na linha do tempo /u, / a linha do tempo (?:abaixo|a seguir|mostra) /u],
  },
  tr: {
    chart: [
      / grafikte /u,
      / grafige (?:gore|bak)/u,
      / (?:asagıdaki|yukarıdaki) grafik/u,
      / (?:bu|su|o) (?:grafik(?:te|ten)?|grafig(?:i|in|e|inde|inden|ine|ini)) /u,
    ],
    image: [
      / (?:resimde|fotografta|gorselde|cizimde|semada|infografikte) /u,
      / (?:asagıdaki|yukarıdaki) (?:resim|fotograf|gorsel|sekil |sekle|cizim|sema)/u,
      / (?:sekil|resim|gorsel) [0-9]+ /u,
    ],
    map: [/ haritada /u, / (?:asagıdaki|yukarıdaki) harita/u],
    panels: [/ cizim [0-9]+ /u, / grafik [2-9] /u, / (?:iki|uc) (?:resim|cizim|gorsel)/u],
    table: [/ tablo(?:da|daki|ya gore) /u, / (?:asagıdaki|yukarıdaki) tablo/u],
    timeline: [/ (?:asagıdaki|yukarıdaki) zaman (?:cizelgesi|seridi|tuneli)| zaman seridi/u],
  },
};

export function getVisualPatterns(language: string): VisualPatterns {
  return PATTERNS[getSupportedLocaleFromLanguage(language)];
}
