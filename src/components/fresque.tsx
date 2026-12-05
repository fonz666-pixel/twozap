import { useId } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { couleurs } from '@/theme';

/**
 * Éléments décoratifs repris de la fresque graffiti de la salle :
 * grosses boules chocolat, pastilles orange, ronds « cibles », bulles crème,
 * éclaboussures orange, bande blanche en diagonale et traits noirs, sur un mur gris.
 * Tout est dessiné en SVG (aucune image à charger) avec les couleurs de theme.ts.
 */

/** Boule en relief (dégradé radial, comme les sphères peintes). */
function Boule({ x, y, r, clair, fonce, id }: { x: number; y: number; r: number; clair: string; fonce: string; id: string }) {
  return (
    <>
      <Defs>
        <RadialGradient id={id} cx="38%" cy="35%" r="65%">
          <Stop offset="0" stopColor={clair} />
          <Stop offset="1" stopColor={fonce} />
        </RadialGradient>
      </Defs>
      <Circle cx={x} cy={y} r={r} fill={`url(#${id})`} />
    </>
  );
}

/** Rond « cible » : anneau noir, fond crème, point noir au centre. */
function Cible({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <G>
      <Circle cx={x} cy={y} r={r} fill={couleurs.carte} stroke={couleurs.texte} strokeWidth={r * 0.22} />
      <Circle cx={x} cy={y} r={r * 0.3} fill={couleurs.texte} />
    </G>
  );
}

/** Bandeau « fresque » pleine largeur (écran de connexion, en-têtes). */
export function Fresque({ hauteur = 220, style }: { hauteur?: number; style?: StyleProp<ViewStyle> }) {
  // Identifiants de dégradés propres à chaque dessin : plusieurs écrans restent dans la page web,
  // et un identifiant en double ferait pointer vers le dégradé d'un écran caché (boules invisibles).
  const u = useId().replace(/:/g, '');
  return (
    <View style={[{ height: hauteur, overflow: 'hidden' }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice">
        <Rect x="0" y="0" width="400" height="220" fill={couleurs.betonClair} />
        {/* bande blanche en diagonale */}
        <Path d="M-20 120 L420 40 L420 70 L-20 150 Z" fill="#FFFFFF" opacity={0.75} />
        {/* grands arcs fins blancs */}
        <Circle cx="60" cy="190" r="70" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity={0.7} />
        <Circle cx="330" cy="40" r="55" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity={0.6} />
        {/* éclaboussures et coups de bombe orange */}
        <Path d="M10 175 C80 150 120 120 175 118 C205 117 215 135 250 128" stroke={couleurs.primaire} strokeWidth="9" fill="none" strokeLinecap="round" />
        <Path d="M215 95 C260 70 300 60 360 72" stroke={couleurs.jaune} strokeWidth="5" fill="none" strokeLinecap="round" />
        <Path d="M300 140 l40 -14" stroke={couleurs.primaire} strokeWidth="7" strokeLinecap="round" />
        <Path d="M120 40 l28 -6" stroke={couleurs.jaune} strokeWidth="6" strokeLinecap="round" />
        {/* traits noirs de calligraphie */}
        <Path d="M150 215 C190 160 230 130 300 100 C330 88 355 70 385 30" stroke={couleurs.texte} strokeWidth="3" fill="none" strokeLinecap="round" />
        <Path d="M250 190 C275 170 300 165 340 170" stroke={couleurs.texte} strokeWidth="2" fill="none" strokeLinecap="round" />
        {/* boules */}
        <Boule id={`b1${u}`} x={70} y={60} r={42} clair={couleurs.marronClair} fonce={couleurs.marron} />
        {/* coulures sous la grosse boule */}
        <Path d="M60 100 l0 22 M80 98 l0 14" stroke={couleurs.marron} strokeWidth="3" strokeLinecap="round" />
        <Boule id={`b2${u}`} x={355} y={160} r={22} clair={couleurs.marronClair} fonce={couleurs.marron} />
        <Boule id={`b3${u}`} x={185} y={60} r={13} clair={couleurs.jaune} fonce={couleurs.primaireFonce} />
        <Boule id={`b4${u}`} x={265} y={175} r={8} clair={couleurs.marronClair} fonce={couleurs.marron} />
        {/* cibles */}
        <Cible x={300} y={115} r={13} />
        <Cible x={130} y={190} r={9} />
        <Cible x={385} y={95} r={7} />
        {/* bulles crème */}
        <Circle cx="235" cy="45" r="9" fill={couleurs.carte} opacity={0.9} />
        <Circle cx="150" cy="95" r="5" fill={couleurs.carte} opacity={0.9} />
        <Circle cx="335" cy="200" r="6" fill={couleurs.carte} opacity={0.9} />
        <Circle cx="20" cy="30" r="4" fill={couleurs.texte} />
        <Circle cx="215" cy="200" r="3" fill={couleurs.primaire} />
        <Circle cx="275" cy="30" r="3" fill={couleurs.primaire} />
      </Svg>
    </View>
  );
}

/** Petit motif (boule, pastille, cible) placé en haut à droite des titres d'écran. */
export function Motif({ taille = 56 }: { taille?: number }) {
  const u = useId().replace(/:/g, '');
  return (
    <Svg width={taille * 1.6} height={taille} viewBox="0 0 90 56">
      <Path d="M4 40 C25 30 45 26 70 30" stroke={couleurs.primaire} strokeWidth="4" fill="none" strokeLinecap="round" opacity={0.85} />
      <Boule id={`m1${u}`} x={62} y={24} r={18} clair={couleurs.marronClair} fonce={couleurs.marron} />
      <Boule id={`m2${u}`} x={30} y={16} r={7} clair={couleurs.jaune} fonce={couleurs.primaireFonce} />
      <Cible x={20} y={44} r={7} />
      <Circle cx="84" cy="48" r="3" fill={couleurs.texte} />
    </Svg>
  );
}

/**
 * Nom de la salle façon fresque : « two » orange, « zap » chocolat,
 * avec les trois barres dorées du logo au-dessus du « o ».
 * [HYPOTHÈSE] rendu typographique en attendant le fichier du logo officiel.
 */
export function Logo({ taille = 52, sousTitre }: { taille?: number; sousTitre?: string }) {
  const barre = (l: number, d: number) => (
    <View style={{ width: taille * l, height: taille * 0.08, backgroundColor: couleurs.jaune, marginLeft: taille * d, marginBottom: taille * 0.04, transform: [{ skewX: '-20deg' }] }} />
  );
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ transform: [{ rotate: '-6deg' }] }}>
        <View style={{ alignSelf: 'center', marginLeft: -taille * 0.2 }}>
          {barre(0.5, 0)}
          {barre(0.38, 0.08)}
          {barre(0.26, 0.16)}
        </View>
        <Text style={{ fontSize: taille, lineHeight: taille * 1.05, fontWeight: '900', fontStyle: 'italic', letterSpacing: -1 }}>
          <Text style={{ color: couleurs.primaire }}>two</Text>
          <Text style={{ color: couleurs.marron }}>zap</Text>
        </Text>
      </View>
      {sousTitre ? (
        <Text style={{ marginTop: 6, color: couleurs.marron, fontSize: 13, fontWeight: '700', letterSpacing: 3, textTransform: 'uppercase' }}>
          {sousTitre}
        </Text>
      ) : null}
    </View>
  );
}
