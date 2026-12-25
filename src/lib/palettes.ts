import { BilingualText, ThemePaletteId } from '../types/content';

export interface SchoolPaletteDefinition {
  id: ThemePaletteId;
  name: BilingualText;
  description: BilingualText;
  swatches: {
    canvas: string;
    surface: string;
    accent: string;
    heritage: string;
    darkAccent: string;
  };
}

export const DEFAULT_PALETTE_ID: ThemePaletteId = 'xavier-navy';

export const VALID_PALETTE_IDS: ThemePaletteId[] = [
  'xavier-navy',
  'heritage-maroon',
  'emerald-crest',
  'saffron-sandstone',
  'sapphire-sky',
  'teal-botanical',
  'plum-academic',
  'charcoal-slate',
  'olive-courtyard',
  'burgundy-rose',
  'ocean-indigo',
  'warm-espresso',
];

export const SCHOOL_PALETTES: SchoolPaletteDefinition[] = [
  {
    id: 'xavier-navy',
    name: {
      en: 'Xavier Royal Navy & Gold',
      gu: 'ઝેવિયર રોયલ નેવી અને ગોલ્ડ',
    },
    description: {
      en: 'Classic Jesuit navy uniform blue paired with warm heritage gold and ivory paper.',
      gu: 'પરંપરાગત નેવી યુનિફોર્મ બ્લુ, હૂંફાળો ગોલ્ડ અને આઇવરી પૃષ્ઠભૂમિ.',
    },
    swatches: {
      canvas: '#fbf9f5',
      surface: '#f4f0e8',
      accent: '#1d3a5f',
      heritage: '#87551c',
      darkAccent: '#7da6d8',
    },
  },
  {
    id: 'heritage-maroon',
    name: {
      en: 'Heritage Maroon & Brass',
      gu: 'હેરિટેજ મરૂન અને બ્રાસ',
    },
    description: {
      en: 'Distinguished academic maroon blazer tone with warm brass accents.',
      gu: 'શાળાની ગૌરવશાળી મરૂન થીમ અને બ્રાસ કલરનો સુંદર સમન્વય.',
    },
    swatches: {
      canvas: '#fcf9f7',
      surface: '#f5eeea',
      accent: '#7c1d2c',
      heritage: '#8f5a1c',
      darkAccent: '#e28c98',
    },
  },
  {
    id: 'emerald-crest',
    name: {
      en: 'Emerald Campus & Ochre',
      gu: 'એમરાલ્ડ કેમ્પસ અને ઓકર',
    },
    description: {
      en: 'Deep campus pine green inspired by shaded school courtyards and trees.',
      gu: 'શાળાના હરિયાળા પ્રાંગણ અને વૃક્ષોથી પ્રેરિત ઘેરો લીલો રંગ.',
    },
    swatches: {
      canvas: '#f8faf8',
      surface: '#eef3ef',
      accent: '#14533c',
      heritage: '#8c5a18',
      darkAccent: '#69c49d',
    },
  },
  {
    id: 'saffron-sandstone',
    name: {
      en: 'Gujarat Sandstone & Indigo',
      gu: 'ગુજરાત સેન્ડસ્ટોન અને ઇન્ડિગો',
    },
    description: {
      en: 'Warm terracotta saffron inspired by Gujarat architecture with deep indigo details.',
      gu: 'ગુજરાતના સ્થાપત્યથી પ્રેરિત કેસરી-ટેરાકોટા અને ઇન્ડિગો રંગ.',
    },
    swatches: {
      canvas: '#fdfaf5',
      surface: '#f6efe4',
      accent: '#9a3412',
      heritage: '#2c426e',
      darkAccent: '#f09464',
    },
  },
  {
    id: 'sapphire-sky',
    name: {
      en: 'Sapphire Uniform Blue',
      gu: 'સેફાયર યુનિફોર્મ બ્લુ',
    },
    description: {
      en: 'Crisp royal cobalt uniform blue with clean alabaster surfaces.',
      gu: 'સ્પષ્ટ રોયલ બ્લુ યુનિફોર્મ થીમ અને સ્વચ્છ સફેદ પૃષ્ઠભૂમિ.',
    },
    swatches: {
      canvas: '#f8fafd',
      surface: '#edf2f9',
      accent: '#1d4ed8',
      heritage: '#7c5319',
      darkAccent: '#7eb2ff',
    },
  },
  {
    id: 'teal-botanical',
    name: {
      en: 'Botanical Teal & Bronze',
      gu: 'બોટનિકલ ટીલ અને બ્રોન્ઝ',
    },
    description: {
      en: 'Calm deep peacock teal paired with muted bronze typography highlights.',
      gu: 'શાંત મોરપીંછ ટીલ રંગ અને બ્રોન્ઝ હાઇલાઇટ્સ.',
    },
    swatches: {
      canvas: '#f7fbfb',
      surface: '#ebf3f3',
      accent: '#0f5c63',
      heritage: '#8a5520',
      darkAccent: '#62c3cc',
    },
  },
  {
    id: 'plum-academic',
    name: {
      en: 'Academic Plum & Gold',
      gu: 'એકેડેમિક પ્લમ અને ગોલ્ડ',
    },
    description: {
      en: 'Ceremonial scholarly plum with warm champagne gold accents.',
      gu: 'શૈક્ષણિક ગરિમા દર્શાવતો જાંબલી-પ્લમ અને ગોલ્ડ રંગ.',
    },
    swatches: {
      canvas: '#fbf9fc',
      surface: '#f3eef6',
      accent: '#5b2166',
      heritage: '#8d5b1a',
      darkAccent: '#cf92db',
    },
  },
  {
    id: 'charcoal-slate',
    name: {
      en: 'Modern Charcoal & Cobalt',
      gu: 'મોડર્ન ચારકોલ અને કોબાલ્ટ',
    },
    description: {
      en: 'Minimal high-contrast slate charcoal with crisp cobalt accents.',
      gu: 'આધુનિક સ્લેટ ચારકોલ અને કોબાલ્ટ બ્લુ હાઇલાઇટ્સ.',
    },
    swatches: {
      canvas: '#f9fafb',
      surface: '#eff1f4',
      accent: '#273647',
      heritage: '#1d4ed8',
      darkAccent: '#93b4dc',
    },
  },
  {
    id: 'olive-courtyard',
    name: {
      en: 'Courtyard Olive & Rust',
      gu: 'ઓલિવ ગ્રીન અને રસ્ટ',
    },
    description: {
      en: 'Earthy olive uniform green paired with warm brick-rust accents.',
      gu: 'કુદરતી ઓલિવ લીલો રંગ અને હૂંફાળા ઈંટ જેવા રસ્ટ શેડ્સ.',
    },
    swatches: {
      canvas: '#fafaf5',
      surface: '#f1f1e6',
      accent: '#3f5321',
      heritage: '#8f3f1d',
      darkAccent: '#a4c472',
    },
  },
  {
    id: 'burgundy-rose',
    name: {
      en: 'Burgundy Rose & Slate',
      gu: 'બર્ગન્ડી રોઝ અને સ્લેટ',
    },
    description: {
      en: 'Refined rosewood burgundy paired with cool slate secondary details.',
      gu: 'સૌમ્ય બર્ગન્ડી રોઝ અને સ્લેટ ગ્રેનો આકર્ષક સમન્વય.',
    },
    swatches: {
      canvas: '#fcf9fa',
      surface: '#f5eef1',
      accent: '#881c46',
      heritage: '#334e68',
      darkAccent: '#e68cab',
    },
  },
  {
    id: 'ocean-indigo',
    name: {
      en: 'Ocean Indigo & Copper',
      gu: 'ઓશન ઇન્ડિગો અને કોપર',
    },
    description: {
      en: 'Rich midnight indigo with bright copper highlights for high clarity.',
      gu: 'ઘેરો ઇન્ડિગો અને તાંબા જેવા કોપર રંગનું આકર્ષક મિશ્રણ.',
    },
    swatches: {
      canvas: '#f8f9fd',
      surface: '#edeff9',
      accent: '#2c3282',
      heritage: '#9c4c1b',
      darkAccent: '#959df0',
    },
  },
  {
    id: 'warm-espresso',
    name: {
      en: 'Warm Espresso & Amber',
      gu: 'વોર્મ એસ્પ્રેસો અને એમ્બર',
    },
    description: {
      en: 'Archival library brown and honey amber evoking heritage school yearbooks.',
      gu: 'ઐતિહાસિક પુસ્તકાલય જેવો ઘેરો બ્રાઉન અને મધ-એમ્બર રંગ.',
    },
    swatches: {
      canvas: '#fcfaf6',
      surface: '#f4eee6',
      accent: '#59351e',
      heritage: '#945a11',
      darkAccent: '#d6a47c',
    },
  },
];

export function isValidPaletteId(value: unknown): value is ThemePaletteId {
  return typeof value === 'string' && VALID_PALETTE_IDS.includes(value as ThemePaletteId);
}
