import { type GoalLensView } from "../../profile/lens/lens-contract";

const concepts = [
  "architecture|arquitectura|arquitetura|architektur|architettura|建築|건축|mimarlık|architektura",
  "art|arte|kunst|美術|芸術|미술|예술|sanat|sztuka",
  "astronomy|astronomía|astronomia|astronomie|天文学|천문학|astronomi",
  "baseball|béisbol|beisebol|野球|야구|beyzbol",
  "basketball|baloncesto|básquetbol|basquete|basket-ball|pallacanestro|バスケットボール|농구|basketbol|koszykówka",
  "biology|biología|biologia|biologie|生物学|생물학|biyoloji",
  "chemistry|química|chimie|chemie|chimica|化学|화학|kimya|chemia",
  "chess|ajedrez|xadrez|échecs|schach|scacchi|チェス|체스|satranç|szachy",
  "cooking|cocina|culinária|cozinha|cuisine|kochen|cucina|料理|요리|yemek pişirme|gotowanie",
  "cycling|ciclismo|cyclisme|radfahren|サイクリング|사이클링|bisiklet|kolarstwo",
  "dance|danza|baile|dança|danse|tanz|ダンス|춤|무용|dans|taniec",
  "design|diseño|デザイン|디자인|tasarım|projektowanie",
  "farming|agricultura|agriculture|landwirtschaft|agricoltura|農業|농업|tarım|rolnictwo",
  "fashion|moda|mode|ファッション|패션",
  "finance|finanzas|finanças|finanzen|finanza|金融|금융|finans|finanse",
  "football|soccer|fútbol|futbol|futebol|fußball|calcio|サッカー|축구|piłka nożna",
  "gardening|jardinería|jardinagem|jardinage|gartenarbeit|giardinaggio|園芸|ガーデニング|원예|bahçecilik|ogrodnictwo",
  "machine learning|aprendizaje automático|aprendizado de máquina|aprendizagem de máquina|apprentissage automatique|maschinelles lernen|apprendimento automatico|機械学習|머신 러닝|머신러닝|makine öğrenimi|uczenie maszynowe",
  "music|música|musique|musik|musica|音楽|음악|müzik|muzyka",
  "nursing|enfermería|enfermagem|soins infirmiers|krankenpflege|infermieristica|看護|看護学|간호|간호학|hemşirelik|pielęgniarstwo",
  "photography|fotografía|fotografia|photographie|fotografie|写真|사진|fotoğrafçılık",
  "physics|física|physique|physik|fisica|物理学|물리학|fizik|fizyka",
  "programming|programación|programação|programmation|programmierung|programmazione|プログラミング|프로그래밍|programlama|programowanie",
  "robotics|robótica|robotique|robotik|robotica|ロボット工学|로봇공학|robotyka",
  "running|correr|corrida|course à pied|laufen|corsa|ランニング|달리기|koşu|bieganie",
  "swimming|natación|natação|natation|schwimmen|nuoto|水泳|수영|yüzme|pływanie",
  "tennis|tenis|tênis|テニス|테니스",
  "travel|viajes|viagens|voyages|reisen|viaggi|旅行|여행|seyahat|podróże",
  "video games|videojuegos|videogames|jogos eletrônicos|jeux vidéo|videospiele|videogiochi|ビデオゲーム|비디오 게임|video oyunları|gry wideo",
];

const worlds = new Map<string, string>();

for (const concept of concepts) {
  const [key, ...aliases] = concept.split("|");

  if (key) {
    worlds.set(key, key);

    for (const alias of aliases) {
      worlds.set(alias, key);
    }
  }
}

export function getWorld(lens: GoalLensView) {
  for (const entry of lens.world) {
    const world = worlds.get(entry.value.trim().normalize().toLowerCase());

    if (world) {
      return world;
    }
  }

  return;
}
