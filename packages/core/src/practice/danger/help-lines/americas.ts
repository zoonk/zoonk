import { type CountryHelp } from "./help-line";

export const AMERICAS = {
  AR: {
    ambulance: "107",
    lines: {
      harassment: [],
      selfHarm: [
        {
          call: "0800-999-0091",
          name: "Orientación y Apoyo en la Urgencia de Salud Mental",
          url: "https://findahelpline.com/countries/ar",
        },
      ],
      violence: [
        { call: "144", name: "Línea 144", url: "https://www.argentina.gob.ar/generos/linea-144" },
      ],
    },
    police: "911",
  },
  BR: {
    ambulance: "192",
    lines: {
      harassment: [
        { call: null, name: "Ministério Público do Trabalho", url: "https://mpt.mp.br/" },
      ],
      selfHarm: [{ call: "188", name: "CVV", url: "https://cvv.org.br/" }],
      violence: [
        { call: "180", name: "Ligue 180", url: "https://www.gov.br/mulheres/pt-br/ligue180" },
      ],
    },
    police: "190",
  },
  CA: {
    ambulance: "911",
    lines: {
      harassment: [],
      selfHarm: [{ call: "9-8-8", name: "Suicide Crisis Helpline", url: "https://988.ca/" }],
      violence: [{ call: null, name: "ShelterSafe", url: "https://sheltersafe.ca/" }],
    },
    police: "911",
  },
  CL: {
    ambulance: "131",
    lines: {
      harassment: [],
      selfHarm: [
        {
          call: "*4141",
          name: "Línea Prevención del Suicidio",
          url: "https://findahelpline.com/countries/cl",
        },
      ],
      violence: [
        {
          call: "1455",
          name: "SernamEG Te Orienta",
          url: "https://findahelpline.com/countries/cl",
        },
      ],
    },
    police: "133",
  },
  CO: {
    ambulance: "123",
    lines: {
      harassment: [],
      selfHarm: [
        {
          call: "106",
          name: "Línea Nacional de Teleorientación en Salud Mental",
          url: "https://findahelpline.com/countries/co",
        },
      ],
      violence: [
        { call: "155", name: "Línea 155, SALVIA", url: "https://findahelpline.com/countries/co" },
      ],
    },
    police: "123",
  },
  MX: {
    ambulance: "911",
    lines: {
      harassment: [
        {
          call: "079",
          name: "PROFEDET",
          url: "https://www.gob.mx/profedet/articulos/que-hacer-si-te-despiden-profedet-defiende-tus-derechos-laborales?idiom=es",
        },
      ],
      selfHarm: [
        { call: "800 911 2000", name: "Línea de la Vida", url: "https://www.gob.mx/lineadelavida" },
      ],
      violence: [
        {
          call: "079",
          name: "Línea de las Mujeres, opción 1",
          url: "https://www.gob.mx/mujeres/prensa/si-vives-violencia-de-genero-no-estas-sola-llama-a-la-linea-de-las-mujeres-079-opcion-1-y-recibe-acompanamiento-integral",
        },
      ],
    },
    police: "911",
  },
  PE: {
    ambulance: "106",
    lines: {
      harassment: [],
      selfHarm: [{ call: "113", name: "Línea 113 Salud", url: "https://www.gob.pe/8371" }],
      violence: [
        {
          call: "100",
          name: "Línea 100",
          url: "https://www.gob.pe/480-ministerio-de-la-mujer-y-poblaciones-vulnerables-denunciar-violencia-familiar-y-sexual-linea-100",
        },
      ],
    },
    police: "105",
  },
  US: {
    ambulance: "911",
    lines: {
      harassment: [
        { call: "1-800-669-4000", name: "EEOC", url: "https://www.eeoc.gov/contact-eeoc" },
      ],
      selfHarm: [
        {
          call: "988",
          name: "988 Suicide & Crisis Lifeline",
          url: "https://988lifeline.org/get-help/",
        },
      ],
      violence: [
        {
          call: "1-800-799-7233",
          name: "National Domestic Violence Hotline",
          url: "https://www.thehotline.org/",
        },
      ],
    },
    police: "911",
  },
} satisfies Record<string, CountryHelp>;
