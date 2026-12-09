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
import { pollockStyle } from './pollock';
import { schieleStyle } from './schiele';
import { davinciStyle } from './davinci';
import { toonStyle } from './toon';
import { asciiFoldStyle } from './asciifold';

/** Style registry (40 styles: Scientific + 19 tactile/sculptural 3D worlds incl. Dim Sum, Borneo Burn, Slovak Folk, Čičmany & Kompót + 20 classic artist & material styles). */
const styles: ArtStyle[] = [
  normalStyle,
  velvetStyle,
  terrariumStyle,
  dimsumStyle,
  borneoStyle,
  botanicalStyle,
  slovakFolkStyle,
  cicmanyStyle,
  kompotStyle,
  coralStyle,
  origamiStyle,
  woodcutStyle,
  balloonStyle,
  gummyStyle,
  siliconeStyle,
  chromeStyle,
  crystalStyle,
  iridescentStyle,
  ceramicStyle,
  clayStyle,
  glassStyle,
  frostedStyle,
  surfaceStyle,
  klimtStyle,
  picassoStyle,
  vanGoghStyle,
  daliStyle,
  hokusaiStyle,
  sumieStyle,
  matisseStyle,
  mondrianStyle,
  kandinskyStyle,
  okeeffeStyle,
  monetStyle,
  warholStyle,
  pollockStyle,
  schieleStyle,
  davinciStyle,
  toonStyle,
  asciiFoldStyle,
];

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
