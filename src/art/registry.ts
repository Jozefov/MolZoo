import type { ArtStyle } from './types';
import { normalStyle } from './normal';
import { gummyStyle } from './gummy';
import { siliconeStyle } from './silicone';
import { chromeStyle } from './chrome';
import { balloonStyle } from './balloon';
import { crystalStyle } from './crystal';
import { iridescentStyle } from './iridescent';
import { coralStyle } from './coral';
import { origamiStyle } from './origami';
import { ceramicStyle } from './ceramic';
import { clayStyle } from './clay';
import { woodcutStyle } from './woodcut';
import { velvetStyle } from './velvet';
import { terrariumStyle } from './terrarium';
import { botanicalStyle } from './botanical';
import { slovakFolkStyle } from './slovakfolk';
import { cicmanyStyle } from './cicmany';
import { kompotStyle } from './kompot';
import { borneoStyle } from './borneo';
import { dimsumStyle } from './dimsum';
import { spaghettiStyle } from './spaghetti';
import { glassStyle } from './glass';
import { frostedStyle } from './frosted';
import { surfaceStyle } from './surface';
import { klimtStyle } from './klimt';
import { picassoStyle } from './picasso';
import { vanGoghStyle } from './vangogh';
import { daliStyle } from './dali';
import { hokusaiStyle } from './hokusai';
import { sumieStyle } from './sumie';
import { matisseStyle } from './matisse';
import { mondrianStyle } from './mondrian';
import { kandinskyStyle } from './kandinsky';
import { okeeffeStyle } from './okeeffe';
import { monetStyle } from './monet';
import { warholStyle } from './warhol';
import { basquiatStyle } from './basquiat';
import { pollockStyle } from './pollock';
import { schieleStyle } from './schiele';
import { davinciStyle } from './davinci';
import { toonStyle } from './toon';
import { childrenStyle } from './children';
import { asciiFoldStyle } from './asciifold';
import { christmasStyle } from './christmas';
import { halloweenStyle } from './halloween';
import { valentineStyle } from './valentine';
import { easterStyle } from './easter';

export type StyleGroup = 'Classic' | 'Nature' | 'Food' | 'Folk' | 'Holidays' | 'Materials' | 'Playful' | 'Artists';

interface GroupedStyles {
  group: StyleGroup;
  items: ArtStyle[];
}

const GROUPED_STYLES: GroupedStyles[] = [
  {
    group: 'Classic',
    items: [normalStyle, surfaceStyle],
  },
  {
    group: 'Nature',
    items: [terrariumStyle, borneoStyle, botanicalStyle, coralStyle, woodcutStyle],
  },
  {
    group: 'Food',
    items: [dimsumStyle, spaghettiStyle, kompotStyle],
  },
  {
    group: 'Folk',
    items: [slovakFolkStyle, cicmanyStyle],
  },
  {
    group: 'Holidays',
    items: [christmasStyle, halloweenStyle, valentineStyle, easterStyle],
  },
  {
    group: 'Materials',
    items: [
      velvetStyle,
      origamiStyle,
      balloonStyle,
      gummyStyle,
      siliconeStyle,
      chromeStyle,
      glassStyle,
      frostedStyle,
      crystalStyle,
      iridescentStyle,
      ceramicStyle,
      clayStyle,
    ],
  },
  {
    group: 'Playful',
    items: [childrenStyle, toonStyle, asciiFoldStyle],
  },
  {
    group: 'Artists',
    items: [
      klimtStyle,
      vanGoghStyle,
      monetStyle,
      daliStyle,
      picassoStyle,
      hokusaiStyle,
      sumieStyle,
      davinciStyle,
      schieleStyle,
      okeeffeStyle,
      matisseStyle,
      kandinskyStyle,
      mondrianStyle,
      pollockStyle,
      warholStyle,
      basquiatStyle,
    ],
  },
];

const GROUP_BY_ID = new Map<string, StyleGroup>();
for (const g of GROUPED_STYLES) {
  for (const st of g.items) GROUP_BY_ID.set(st.id, g.group);
}

/** Style registry (47 styles organized into 8 consistent groups: Classic, Nature, Food, Folk, Holidays, Materials, Playful, Artists). */
const styles: ArtStyle[] = GROUPED_STYLES.flatMap((g) => g.items);

export function styleGroupOf(id: string): StyleGroup {
  return GROUP_BY_ID.get(id) ?? 'Classic';
}

export function registerStyle(s: ArtStyle) {
  const i = styles.findIndex((x) => x.id === s.id);
  if (i >= 0) styles[i] = s;
  else styles.push(s);
}
export const allStyles = (): readonly ArtStyle[] => styles;
export function getStyle(id: string): ArtStyle {
  const s = styles.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown style "${id}". Available: ${styles.map((x) => x.id).join(', ')}`);
  return s;
}
