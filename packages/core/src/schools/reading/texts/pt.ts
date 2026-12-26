import { type WrittenText } from "./written-text";

/** From the 1921 edition, in today's spelling. */
const LOBATO = {
  author: "Monteiro Lobato",
  source: "https://pt.wikisource.org/wiki/Fabulas_de_Narizinho",
};

/** Ours unless they name an author. No numbers: a listener may write "9" for "nove". */
export const PORTUGUESE_TEXTS: readonly WrittenText[] = [
  {
    key: "pt-o-pato-no-pote",
    text: `O pato viu um pote no chão. O pote era de mel. O pato pôs o bico no pote. Hum, que bom!

Mas o bico não saiu mais. O pato pulou. O pato rolou. E nada do pote sair.

A vaca viu e riu. O gato viu e riu. O rato não riu. Ele foi lá e puxou o pote com o rabo.

Ploft! O bico saiu.

— Quer mel? — disse o pato.

O rato quis. E o pato e o rato comeram o mel até o fim.`,
    title: "O pato no pote",
  },
  {
    key: "pt-a-chuva-e-o-sapo",
    text: `O sapo só sai se a chuva cai. Se faz sol, ele fica no fundo do poço.

Hoje fez sol o dia todo. O sapo olhou para cima e viu o céu azul.

— Cadê a chuva? — disse ele.

A nuvem ouviu. Ela era bem fina e bem branca. Ela fez força, fez força e ficou cinza. Aí caiu um pingo. Só um.

O pingo caiu bem no nariz do sapo.

— Isso já dá! — disse o sapo. E ele saiu do poço e cantou a noite toda.`,
    title: "A chuva e o sapo",
  },
  {
    key: "pt-o-dente-da-bia",
    text: `O dente da Bia ficou mole. Ela mexia nele com a língua o dia todo. Ele ia para lá e para cá, mas não caía.

Na escola, ela mordeu um pão bem duro. Depois sentiu um buraco. O dente sumiu!

Bia olhou no prato. Olhou no chão. Os amigos também olharam. Eles acharam uma colher, um botão e um grão de milho, mas não acharam o dente.

— Acho que você comeu o dente — disse o Beto.

Bia riu muito. De noite, ela fez um bilhete e pôs no lugar do dente: "Fada, meu dente está na minha barriga. Não vem buscar, tá?"`,
    title: "O dente da Bia",
  },
  {
    key: "pt-o-barco-do-vovo",
    text: `Vovô tem um barco azul. Nas férias, ele me levou para pescar no rio.

Saímos de casa no escuro. A água estava lisa, e o ar tinha cheiro de mato molhado. Vovô remava, e eu segurava a rede.

— Quando a gente pode falar? — eu perguntei bem baixo.

— Quando os peixes dormirem — disse ele.

Então ficamos quietos, ouvindo. Um sapo pulou na água. Lá longe, um pássaro chamou o outro. O céu ficou rosa e depois ficou dourado.

A gente não pegou nenhum peixe. Mas na volta eu falei para o vovô que aquele foi o melhor dia das férias.`,
    title: "O barco do vovô",
  },
  {
    key: "pt-a-danca-das-abelhas",
    text: `A abelha não fala, mas sabe contar para as irmãs onde tem comida. Ela conta dançando.

Quando acha um campo cheio de flores, a abelha volta para casa. Lá dentro, ela corre em linha reta e balança o corpo de um lado para o outro. As outras chegam bem perto e sentem a dança no escuro.

A dança é como um mapa. Se a abelha corre para cima, as flores estão do lado do sol. Se ela balança por muito tempo, as flores estão longe. Se a dança é curta, elas estão perto.

Logo as outras saem voando. Elas nunca viram aquele campo, mas já sabem chegar lá.`,
    title: "A dança das abelhas",
  },
  {
    author: LOBATO.author,
    key: "pt-o-leao-e-o-ratinho",
    source: LOBATO.source,
    text: `Ao sair do seu buraco achou-se um ratinho entre as patas do leão. Estacou, de pelos em pé, paralisado pelo terror. O leão, porém, não lhe fez mal nenhum.

— Segue em paz, ratinho; não tenhas medo do teu rei.

O pobre rato sumiu-se, radiante de alegria.

Dias depois cai o leão numa rede. Urra desesperadamente, debate-se, estorce-se, e quanto mais se agita mais preso no laço se sente.

Atraído pelo rumor, surge o ratinho.

— Amor com amor se paga, diz lá consigo; e põe-se a roer as cordas. Rói que rói, horas a fio, e tanto faz que consegue romper uma das malhas. E como a rede era das tais que, rompida a primeira malha, as outras se afrouxam, pôde o leão deslindar-se e fugir.

Mais vale paciência pequenina que arrancos de leão.`,
    title: "O leão e o ratinho",
  },
  {
    key: "pt-a-noite-sem-luz",
    text: `A chuva chegou logo depois do jantar. O vento batia nas janelas do prédio. De repente, todas as luzes se apagaram.

Davi esperou os olhos se acostumarem com o escuro. Ele ouviu portas abrindo no corredor e gente chamando uns aos outros. Alguém dava risada.

A mãe achou uma lanterna, e eles saíram para ver. Vizinhos que nunca tinham conversado estavam sentados juntos na escada. Dona Célia trouxe um bolo de fubá. Um moço do último andar tocava uma música lenta no violão.

Quando a luz voltou, todo mundo piscou e reclamou. Ninguém queria ir para casa.

— Amanhã, na mesma hora? — perguntou dona Célia. E a escada inteira bateu palmas.`,
    title: "A noite sem luz",
  },
  {
    key: "pt-o-polvo-que-fugiu",
    text: `O polvo não tem nenhum osso. Se o bico dele passa por um buraco, o resto do corpo passa também, mesmo que o buraco pareça pequeno demais.

Inky era um polvo que morava em um aquário na Nova Zelândia. Certa noite, alguém deixou a tampa do tanque um pouco aberta. Inky subiu, escorregou pelo chão e entrou em um cano estreito. O cano ia direto para o mar, e ninguém nunca mais viu o polvo.

Os cientistas não se espantaram. Os polvos abrem potes, resolvem desafios e lembram do rosto das pessoas. Alguns já foram pegos entrando no tanque do lado para comer os peixes e voltando para casa antes de o dia nascer.

No aquário, todos sentiram saudade. Mas ninguém ficou bravo. Eles acham que Inky só estava curioso para conhecer o mundo lá fora.`,
    title: "O polvo que fugiu",
  },
  {
    author: LOBATO.author,
    key: "pt-a-coruja-e-a-aguia",
    source: LOBATO.source,
    text: `Coruja e águia, depois de velha dissensão, resolveram fazer as pazes.

— Basta de guerra, amiga. O mundo é grande e tolice maior andarmos uma a comer os filhos da outra.

— Perfeitamente, retrucou a águia. Também eu não quero outra coisa.

— Nesse caso assentemos nisto: de ora em diante nunca paparás os filhos meus.

— Muito bem. Mas como posso distinguir dos outros os teus filhotes?

— Coisa fácil. Sempre que deres com uns borrachos lindos, bem feitos de corpo, alegres, vivos, cheios de um encanto especial que não existe em filhotes de nenhuma outra espécie, já sabes, são os meus.

— Feito! rematou a águia.

Dias depois, andando à caça, encontrou a águia um ninho com uns monstrenguinhos dentro, a piar, de bico aberto.

— Horríveis bichos! disse ela. Vê-se logo que não são os filhos da coruja. E papou-os.

Mas eram os filhos da coruja, e a triste mãe, ao regressar, chorou amargamente o desastre, indo ajustar contas com a rainha das aves.

— Quê? disse esta, admirada. Teus filhos, aqueles monstrozinhos? Pois, olha, não pareciam nada com o retrato que deles me fizeste!

Para retrato de filho ninguém acredite em pintor pai. Lá diz o ditado: quem o feio ama bonito lhe parece.`,
    title: "A coruja e a águia",
  },
  {
    key: "pt-a-ponte-de-raizes",
    text: `Nas montanhas do nordeste da Índia, algumas pontes são vivas. Os rios de lá sobem depressa na estação das chuvas, e uma ponte de madeira apodrece em poucos anos. Por isso, os moradores aprenderam a cultivar as pontes em vez de construir.

Tudo começa com uma figueira plantada na beira do rio. Quando aparecem as raízes compridas, as famílias guiam cada uma delas por cima da água, dentro de troncos ocos. O trabalho é lento. Uma avó pode começar uma ponte que só os netos vão conseguir atravessar.

Depois que alcançam a outra margem, as raízes entram na terra e continuam crescendo. Outras raízes são trançadas para formar o piso e o corrimão. Uma ponte comum fica mais fraca com a idade. A ponte viva fica mais forte, e acredita-se que algumas existam há séculos.`,
    title: "A ponte de raízes",
  },
  {
    key: "pt-atras-da-cortina",
    text: `Ninguém reparou que Janaína sabia a peça inteira de cor. O trabalho dela era abrir a cortina. Ela passava os ensaios na sombra, mexendo os lábios em silêncio.

Na noite da festa, o ator principal perdeu a voz. A professora olhou em volta, assustada. As famílias já enchiam o salão, e a banda já afinava os violões.

— Eu posso tentar — Janaína ouviu a própria voz dizer.

A roupa era enorme, e alguém prendeu o pano com alfinetes. Quando a cortina abriu, as luzes do palco surpreenderam a menina. Por um instante terrível, a cabeça dela ficou vazia. Então ela lembrou das tardes quietas atrás da cortina, e a primeira fala saiu sozinha.

No fim, a professora perguntou por que ela nunca tinha contado que sabia o papel. Janaína pensou um pouco.

— Vocês nunca perguntaram quem estava atrás da cortina — respondeu.`,
    title: "Atrás da cortina",
  },
];
