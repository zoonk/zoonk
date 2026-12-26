import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

const PLACE = { country: "PL" };

export const POLAND_LABOR_CODE: OfficialText = {
  articles: {
    "art. 209¹":
      "wyznaczyć pracowników do: … udzielania pierwszej pomocy … wykonywania działań w zakresie zwalczania pożarów i ewakuacji pracowników … Liczba pracowników, o których mowa w § 1 pkt 2, ich szkolenie oraz wyposażenie powinny uwzględniać rodzaj i poziom występujących zagrożeń.",
    "art. 237³ § 2":
      "Pracodawca jest obowiązany zapewnić przeszkolenie pracownika w zakresie bezpieczeństwa i higieny pracy przed dopuszczeniem go do pracy oraz prowadzenie okresowych szkoleń w tym zakresie.",
    "art. 237³ § 2²":
      "nie jest wymagane w przypadku pracownika na stanowisku administracyjno-biurowym, gdy rodzaj przeważającej działalności pracodawcy w rozumieniu przepisów o statystyce publicznej znajduje się w grupie działalności, dla której ustalono niewyższą niż trzecia kategorię ryzyka … chyba że z oceny ryzyka, o której mowa w art. 226 pkt 1, wynika, że jest to konieczne.",
    "art. 237³ § 2³ i 2⁴":
      "w terminie niedłuższym niż 6 miesięcy, licząc od dnia ustalenia wyższej kategorii ryzyka. … w terminie niedłuższym niż 6 miesięcy, licząc od dnia dokonania oceny ryzyka.",
    "art. 237³ § 2¹":
      "Pracodawca jest obowiązany odbyć szkolenie w dziedzinie bezpieczeństwa i higieny pracy w zakresie niezbędnym do wykonywania ciążących na nim obowiązków. Szkolenie to powinno być okresowo powtarzane.",
    "art. 237³ § 3": "odbywają się w czasie pracy i na koszt pracodawcy.",
    "art. 237⁶ § 1":
      "Pracodawca jest obowiązany dostarczyć pracownikowi nieodpłatnie środki ochrony indywidualnej zabezpieczające przed działaniem niebezpiecznych i szkodliwych dla zdrowia czynników występujących w środowisku pracy oraz informować go o sposobach posługiwania się tymi środkami.",
    "art. 283 § 1":
      "Kto, będąc odpowiedzialnym za stan bezpieczeństwa i higieny pracy albo kierując pracownikami lub innymi osobami fizycznymi, nie przestrzega przepisów lub zasad bezpieczeństwa i higieny pracy, podlega karze grzywny od 2000 zł do 60 000 zł.",
  },
  id: "poland-labor-code",
  name: "Kodeks pracy",
  place: PLACE,
  readOn: READ_ON,
  title: "Kodeks pracy, Dz.U. 2026 poz. 1245",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2026/1245/text.pdf",
};

export const POLAND_SAFETY: OfficialText = {
  articles: {
    "§ 11 ust. 1 i 6":
      "Instruktaż stanowiskowy przeprowadza się przed dopuszczeniem do wykonywania pracy na określonym stanowisku … Instruktaż stanowiskowy kończy się sprawdzianem wiedzy i umiejętności",
    "§ 11 ust. 3":
      "wprowadzenia do stosowania substancji o działaniu szkodliwym dla zdrowia albo niebezpiecznym oraz nowych lub zmienianych narzędzi, maszyn i innych urządzeń – pracownik zatrudniony na tym stanowisku odbywa instruktaż stanowiskowy",
    "§ 11 ust. 5":
      "Instruktaż stanowiskowy przeprowadza wyznaczona przez pracodawcę osoba kierująca pracownikami lub pracodawca, jeżeli osoby te posiadają odpowiednie kwalifikacje i doświadczenie zawodowe oraz są przeszkolone w zakresie metod prowadzenia instruktażu stanowiskowego.",
    "§ 15 ust. 1":
      "nie rzadziej niż raz na 3 lata, a na stanowiskach, na których są wykonywane prace szczególnie niebezpieczne, nie rzadziej niż raz w roku.",
    "§ 15 ust. 2":
      "nie rzadziej niż raz na 5 lat, a w przypadku pracowników na stanowiskach administracyjno-biurowych nie rzadziej niż raz na 6 lat.",
    "§ 15 ust. 4":
      "w okresie do 6 miesięcy od rozpoczęcia pracy na tych stanowiskach, natomiast osób zatrudnionych na stanowiskach wymienionych w § 14 ust. 2 pkt 2–6 – w okresie do 12 miesięcy od rozpoczęcia pracy na tych stanowiskach.",
    "§ 16 ust. 1 i 3":
      "szkolenie okresowe kończą się egzaminem … Odpis zaświadczenia jest przechowywany w aktach osobowych uczestnika szkolenia.",
    "§ 9 ust. 1 i § 10":
      "Instruktaż ogólny odbywają, przed dopuszczeniem do wykonywania pracy, nowo zatrudnieni pracownicy … Instruktaż ogólny prowadzi pracownik służby bezpieczeństwa i higieny pracy, osoba wykonująca u pracodawcy zadania tej służby albo pracodawca, który sam wykonuje takie zadania, lub pracownik wyznaczony przez pracodawcę",
  },
  id: "poland-safety",
  name: "Szkolenie BHP, Dz.U. 2024 poz. 1327",
  place: PLACE,
  readOn: READ_ON,
  title: "Rozporządzenie w sprawie szkolenia w dziedzinie bezpieczeństwa i higieny pracy",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2024/1327/text.pdf",
};

export const POLAND_SAFETY_RECORD: OfficialText = {
  articles: {
    "§ 12 ust. 1":
      "odpowiednio pracownik oraz kierownik komórki organizacyjnej potwierdzają w postaci papierowej lub elektronicznej.",
    "§ 12 ust. 3": "Karta szkolenia wstępnego … są przechowywane w aktach osobowych pracownika.",
  },
  id: "poland-safety-record",
  name: "Karta szkolenia, Dz.U. 2025 poz. 1640",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Rozporządzenie zmieniające rozporządzenie w sprawie szkolenia w dziedzinie bezpieczeństwa i higieny pracy",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2025/1640/text.pdf",
};

export const POLAND_SCREENS: OfficialText = {
  articles: {
    "§ 2 pkt 4":
      "użytkującą w czasie pracy monitor ekranowy co najmniej przez połowę dobowego wymiaru czasu pracy.",
    "§ 7":
      "łączenie przemienne pracy związanej z obsługą monitora ekranowego z innymi rodzajami prac nieobciążającymi narządu wzroku i wykonywanymi w innych pozycjach ciała – przy nieprzekraczaniu godziny nieprzerwanej pracy przy obsłudze monitora ekranowego lub … co najmniej 5-minutową przerwę, wliczaną do czasu pracy, po każdej godzinie pracy przy obsłudze monitora ekranowego.",
  },
  id: "poland-screens",
  name: "Monitory ekranowe, Dz.U. 2025 poz. 58",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Rozporządzenie w sprawie bezpieczeństwa i higieny pracy na stanowiskach wyposażonych w monitory ekranowe",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2025/58/text.pdf",
};

export const POLAND_LIFTING: OfficialText = {
  articles: {
    "§ 5 ust. 1":
      "Przed dopuszczeniem pracownika do ręcznych prac transportowych pracodawca jest obowiązany: … przeszkolić pracowników w dziedzinie bezpieczeństwa i higieny pracy, w tym w szczególności w zakresie prawidłowych sposobów wykonywania ręcznych prac transportowych",
  },
  id: "poland-lifting",
  name: "Prace transportowe, Dz.U. 2018 poz. 1139",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Rozporządzenie w sprawie bezpieczeństwa i higieny pracy przy ręcznych pracach transportowych",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2018/1139/text.pdf",
};

export const POLAND_FORKLIFTS: OfficialText = {
  articles: {
    "§ 18":
      "wystawione do dnia 31 grudnia 2004 r. zachowują ważność nie dłużej niż do dnia 31 grudnia 2023 r. … wystawione do dnia 31 grudnia 2014 r. zachowują ważność nie dłużej niż do dnia 31 grudnia 2026 r. … wystawione od dnia 1 stycznia 2015 r. zachowują ważność nie dłużej niż do dnia 31 grudnia 2027 r.",
    "§ 4 ust. 1":
      "Do obsługi wózków jezdniowych podnośnikowych z mechanicznym napędem podnoszenia dopuszcza się osobę, która ukończyła 18 lat i posiada: … zaświadczenie kwalifikacyjne do obsługi wózków jezdniowych",
    "§ 5 ust. 1":
      "Przed dopuszczeniem do pracy operator wózka zapoznaje się w szczególności z: … instrukcją wózka jezdniowego",
  },
  id: "poland-forklifts",
  name: "Wózki jezdniowe, Dz.U. 2020 poz. 852",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Rozporządzenie w sprawie bezpieczeństwa i higieny pracy przy użytkowaniu wózków jezdniowych z napędem silnikowym",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2020/852/text.pdf",
};

export const POLAND_INFECTIONS: OfficialText = {
  articles: {
    "§ 7 pkt 12": "zapewniania pracownikom systematycznego szkolenia",
    "§ 9 ust. 2":
      "Szkolenie jest przeprowadzane w trybie określonym w przepisach w sprawie szkolenia w dziedzinie bezpieczeństwa i higieny pracy.",
  },
  id: "poland-biological-agents",
  name: "Czynniki biologiczne, Dz.U. 2026 poz. 103",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Rozporządzenie w sprawie szkodliwych czynników biologicznych dla zdrowia w środowisku pracy",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2026/103/text.pdf",
};

export const POLAND_FOOD: OfficialText = {
  articles: {
    "art. 59 ust. 2":
      "Osoba pracująca w styczności z żywnością powinna uzyskać … orzeczenie lekarskie dla celów sanitarno-epidemiologicznych",
    "art. 59 ust. 3":
      "jest potwierdzane dokumentacją o przeprowadzonych szkoleniach lub udzielonym instruktażu osobom wykonującym prace przy produkcji lub w obrocie żywnością oraz osobom odpowiedzialnym za wdrożenie i stosowanie zasad systemu HACCP w zakładzie.",
    "art. 59 ust. 4 i 5":
      "jest obowiązany przechowywać w aktach osobowych orzeczenia lekarskie i dokumentację … Kopie orzeczenia lekarskiego oraz dokumentacji, o których mowa w ust. 2 i 3, znajdują się w miejscu wykonywania pracy",
  },
  id: "poland-food",
  name: "Bezpieczeństwo żywności, Dz.U. 2026 poz. 1399",
  place: PLACE,
  readOn: READ_ON,
  title: "Ustawa o bezpieczeństwie żywności i żywienia",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2026/1399/text.pdf",
};

export const POLAND_MONEY: OfficialText = {
  articles: {
    "art. 52 ust. 1":
      "Instytucje obowiązane zapewniają udział osób wykonujących obowiązki związane z przeciwdziałaniem praniu pieniędzy oraz finansowaniu terroryzmu w programach szkoleniowych dotyczących realizacji tych obowiązków",
    "art. 52 ust. 2":
      "zapewniać aktualną wiedzę w zakresie realizacji obowiązków instytucji obowiązanej",
  },
  id: "poland-money-laundering",
  name: "Pranie pieniędzy, Dz.U. 2025 poz. 644",
  place: PLACE,
  readOn: READ_ON,
  title: "Ustawa o przeciwdziałaniu praniu pieniędzy oraz finansowaniu terroryzmu",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2025/644/text.pdf",
};

export const POLAND_CYBERSECURITY: OfficialText = {
  articles: {
    "art. 8e ust. 1":
      "Kierownik podmiotu kluczowego lub podmiotu ważnego oraz osoba, której powierzono obowiązki kierownika w zakresie cyberbezpieczeństwa, raz w roku kalendarzowym przechodzi szkolenie.",
    "art. 8e ust. 3": "Udział w szkoleniu jest udokumentowany.",
  },
  id: "poland-cybersecurity",
  name: "Cyberbezpieczeństwo, Dz.U. 2026 poz. 252",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Ustawa z dnia 23 stycznia 2026 r. o zmianie ustawy o krajowym systemie cyberbezpieczeństwa oraz niektórych innych ustaw",
  url: "https://api.sejm.gov.pl/eli/acts/DU/2026/252/text.pdf",
};
