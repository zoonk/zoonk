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
    /^ the \p{L}+ in the (?:picture|illustration|diagram) /mu,
    /(?:^| (?:see|find|look|shown)|^ (?:what|which|who|how many|how much) .*) (?:in|on) the (?:image|picture|photo|illustration|cartoon|drawing|diagram|infographic|flowchart|schematic)s? (?!appears? |shows? up )/mu,
    / the (?:image|picture|photo|figure|illustration|diagram|infographic|flowchart) (?:below|above) /u,
    /^ the (?:image|picture|photo|figure|illustration|diagram|infographic|flowchart) shows /mu,
    / (?:look at|see|in) the (?:image|figure) (?:below|above) /u,
    / (?:look at|inspect|check|see) the (?:image|picture|photo|figure|drawing|diagram|infographic|flowchart|comic strip) /u,
    / (?:image|picture|figure|photo) [0-9]+ /u,
  ],
  map: [/ the map (?:below|above|shows) /u, / look at the map /u],
  panels: [
    / drawing [0-9]+ /u,
    / (?:chart|graph) [2-9] /u,
    / (?:look at|compare|inspect|see) the (?:two|three) (?:pictures|drawings|images) /u,
    / the (?:two|three) (?:pictures|drawings|images) (?:below|above) /u,
  ],
  table: [
    /(?:^| (?:look|find|read|check|see)|^ (?:what|which|who|how many|how much) .*) (?:in|from) the table /mu,
    / (?:read|check|use|look at|consult) the table /u,
    / the table (?:below|above) /u,
    /^ the table shows /mu,
    / a table shows /u,
  ],
  timeline: [/ (?:on|in) the timeline /u, / the timeline (?:below|above|shows) /u],
};

const PATTERNS: Readonly<Record<SupportedLocale, VisualPatterns>> = {
  de: {
    chart: [
      / (?:im|auf dem|dieses|diesem|jenes|jenem) (?:diagramm|schaubild) /u,
      / das diagramm (?:unten|zeigt) /u,
    ],
    image: [
      /(?:^| (?:siehst du|siehst|erkennst du)|^ (?:was|wer|welche[rsnm]?|wie viele?) .*) (?:auf dem|in dem|im) (?:bild|foto|schema) /mu,
      / (?:betrachte|sieh dir) das (?:bild|foto) /u,
      / (?:auf|in) den bildern /u,
      / (?:auf|in) der (?:skizze|infografik|abbildung) /u,
      / im schema /u,
      / bild [0-9]+ /u,
    ],
    map: [/ (?:auf|in) der karte /u],
    panels: [],
    table: [
      /(?:^| (?:lies|suche|finde|schau)|^ (?:was|wer|welche[rsnm]?|wie viele?) .*) (?:in|aus) der tabelle /mu,
      / (?:lies|betrachte|nutze) die tabelle /u,
      / die tabelle (?:unten|zeigt) /u,
    ],
    timeline: [/ (?:auf dem|am) zeitstrahl /u],
  },
  en: EN_PATTERNS,
  es: {
    chart: [/ (?:el|este|ese) grafico /u, / (?:la|esta|esa) grafica /u, / en el diagrama /u],
    image: [
      /(?:^| (?:ves|observa|mira)|^ +(?:que|quien|cual|cuales|cuant[oa]s?) .*) en (?:la|las) (?:imagen|imagenes|foto|fotos|ilustracion|vineta|figura|infografia) (?!aparece)/mu,
      / (?:observa|mira) (?:la|las) (?:imagen|imagenes|foto|figura|tira comica|vineta) /u,
      / (?:observa|mira) el (?:diagrama|esquema) /u,
      /(?:^| (?:ves|observa|mira)|^ +(?:que|quien|cual|cuales|cuant[oa]s?) .*) en el (?:dibujo|diagrama|esquema) /mu,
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
      / (?:mira|observa|compara) (?:los|las) (?:dos|tres) (?:imagenes|dibujos) /u,
      / (?:dos|tres) (?:imagenes|dibujos) (?:de abajo|siguientes) /u,
    ],
    table: [
      /(?:^| (?:busca|mira|consulta|encuentra|lee)|^ +(?:que|quien|cual|cuales|cuant[oa]s?) .*) en la tabla /mu,
      / (?:consulta|observa|lee|usa|mira) la tabla /u,
      / la tabla (?:siguiente|de abajo) /u,
      /^ la tabla muestra /mu,
    ],
    timeline: [/ en la linea de tiempo /u, / la linea de tiempo (?:muestra|siguiente) /u],
  },
  fr: {
    chart: [/ (?:le|ce) graphique /u, / (?:(?:dans|sur) le|ce) diagramme /u],
    image: [
      /(?:^| (?:vois tu|voit on|regarde)|^ (?:que|qui|quel(?:le)?s?|combien|qu est ce) .*) (?:sur|dans) (?:l image|la photo|l illustration|la figure|les images|le schema|l infographie|le dessin) /mu,
      / (?:observe|regarde) (?:l image|la photo|le dessin) /u,
      / l image (?:ci dessous|ci dessus) /u,
      /^ l image montre /mu,
      / image [0-9]+ /u,
    ],
    map: [/ (?:sur )?la carte (?:ci dessous|ci dessus|montre) /u],
    panels: [],
    table: [
      /(?:^| (?:cherche|trouve|lis)|^ (?:que|qui|quel(?:le)?s?|combien) .*) dans le tableau /mu,
      / (?:consulte|regarde|lis|utilise) le tableau /u,
      / le tableau (?:ci dessous|suivant|montre) /u,
    ],
    timeline: [/ sur la frise /u],
  },
  it: {
    chart: [
      / (?:nel|sul|dal|questo|quel) grafico /u,
      / il grafico (?:qui sotto|sotto|seguente|mostra) /u,
    ],
    image: [
      /(?:^| (?:vedi|osserva|guarda)|^ (?:cosa|che|chi|qual[ei]?|quant[ei]) .*) (?:nell|nella|sull|sulla|dall|dalla) (?:immagine|immagini|foto|illustrazione|vignetta|infografica) /mu,
      / (?:nella|sulla|dalla) figura (?!(?:retorica|retoriche|professionale|chiave|del|della|dello|dei|degli|delle|di) )/u,
      /(?:^| (?:vedi|osserva|guarda)|^ (?:cosa|che|chi|qual[ei]?|quant[ei]) .*) (?:nel|sul|dal) (?:disegno|diagramma) (?!di legge )/mu,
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
      / (?:osserva|guarda|confronta) (?:le|i) (?:due|tre) (?:immagini|disegni) /u,
    ],
    table: [
      /(?:^| (?:leggi|cerca|trova|vedi)|^ (?:cosa|che|chi|qual[ei]?|quant[ei]) .*) (?:nella|dalla) tabella /mu,
      / nella tabella ci sono /u,
      / (?:consulta|leggi|usa|guarda) la tabella /u,
      / la tabella (?:qui sotto|sotto|seguente|mostra) /u,
    ],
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
    panels: [/(?:2|3|２|３|二|三)つの(?:図(?!形)|絵|写真|イラスト)を(?:見|比べ)/u],
    table: [/(?:下|上|次|左|右)の表(?!\p{Script=Han})/u, /この表(?:を|から|で|に|の)/u],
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
    panels: [/ (?:두|세) (?:그림|사진|그래프)(?:을|를) (?:보|비교)/u],
    table: [
      / (?:아래|위|다음)의? 표(?: |를|에|의|는|와|로)/u,
      /^ 표에서/mu,
      / 표에서 .*?(?:찾으세요|보세요|얼마|무엇)/u,
      / 표 ?[0-9]+ /u,
    ],
    timeline: [/ 연표/u, / (?:아래|위|다음)의? 타임라인/u],
  },
  pl: {
    chart: [
      / na (?:wykresie|diagramie) /u,
      / wykres (?:ponizej|powyzej|pokazuje) /u,
      / (?:ten wykres|tym wykres(?:ie|em)|tego wykresu|temu wykresowi) /u,
    ],
    image: [
      /(?:^| (?:widzisz|spojrz)|^ (?:co|kto|ktor[aye]|ile|jak[ai]) .*) na (?:rysunku|zdjeciu|ilustracji|obrazku|schemacie|infografice) /mu,
      / (?:spojrz|popatrz) na (?:rysunek|zdjecie|ilustracje|obrazek|schemat) /u,
      / (?:rysunek|zdjecie|ilustracja|obrazek|schemat) (?:ponizej|powyzej|pokazuje) /u,
      / (?:rysunek|ilustracja|zdjecie) [0-9]+ /u,
    ],
    map: [/ na mapie /u, / (?:spojrz|popatrz) na mape /u, / mapa (?:ponizej|powyzej|pokazuje) /u],
    panels: [
      / wykres [2-9] /u,
      / (?:porownaj|obejrzyj) (?:dwa|trzy) (?:rysunki|obrazki|wykresy) /u,
    ],
    table: [
      /(?:^| (?:odczytaj|sprawdz|znajdz)|^ (?:co|kto|ktor[aye]|ile|jak[ai]) .*) (?:w|z) tabeli /mu,
      / (?:sprawdz|przeczytaj) tabele /u,
      / tabela (?:ponizej|powyzej|pokazuje) /u,
    ],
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
      /^ (?:resimde|fotografta|gorselde|cizimde|semada|infografikte) /mu,
      / (?:resimde|fotografta|cizimde) .*(?:goruyorsun|hangi|kac) /u,
      / (?:resme|fotografa) bak/u,
      / (?:asagıdaki|yukarıdaki) (?:resim|fotograf|gorsel|sekil |sekle|cizim|sema)/u,
      / (?:sekil|resim|gorsel) [0-9]+ /u,
    ],
    map: [/ haritada /u, / (?:asagıdaki|yukarıdaki) harita/u],
    panels: [
      / cizim [0-9]+ /u,
      / grafik [2-9] /u,
      / (?:iki|uc) (?:resmi|cizimi|gorseli) (?:karsılastır|incele)/u,
    ],
    table: [
      /^ tabloda /mu,
      / tabloda .*(?:goruyorsun|hangi|kac|bul) /u,
      / tablo(?:daki|ya gore|ya bak|yu incele)/u,
      / (?:asagıdaki|yukarıdaki) tablo/u,
    ],
    timeline: [/ (?:asagıdaki|yukarıdaki) zaman (?:cizelgesi|seridi|tuneli)| zaman seridi/u],
  },
};

export function getVisualPatterns(language: string): VisualPatterns {
  return PATTERNS[getSupportedLocaleFromLanguage(language)];
}
