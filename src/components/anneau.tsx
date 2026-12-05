import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { couleurs, polices } from '@/theme';

const CercleAnime = Animated.createAnimatedComponent(Circle);

/**
 * Anneau de progression (façon applis de sport) : piste sombre, arc dégradé qui se remplit
 * à l'ouverture de l'écran, valeur au centre. `part` va de 0 à 1 (au-delà : anneau plein).
 */
export function Anneau({
  part, taille = 120, epaisseur = 12, couleur = couleurs.primaire, couleur2, valeur, legende, id,
}: {
  part: number; taille?: number; epaisseur?: number; couleur?: string; couleur2?: string;
  valeur?: string; legende?: string; id: string;
}) {
  const r = (taille - epaisseur) / 2;
  const tour = 2 * Math.PI * r;
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: Math.max(0, Math.min(part, 1)), duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [part, anim]);
  const decalage = anim.interpolate({ inputRange: [0, 1], outputRange: [tour, 0] });
  return (
    <View style={{ width: taille, height: taille, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={taille} height={taille} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <LinearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={couleur2 ?? couleurs.jaune} />
            <Stop offset="1" stopColor={couleur} />
          </LinearGradient>
        </Defs>
        <Circle cx={taille / 2} cy={taille / 2} r={r} stroke={couleurs.piste} strokeWidth={epaisseur} fill="none" />
        <CercleAnime cx={taille / 2} cy={taille / 2} r={r} stroke={`url(#g${id})`} strokeWidth={epaisseur} fill="none"
          strokeLinecap="round" strokeDasharray={`${tour} ${tour}`} strokeDashoffset={decalage} />
      </Svg>
      {valeur ? <Text style={{ fontFamily: polices.chiffre, fontSize: taille * 0.28, color: couleurs.titre }}>{valeur}</Text> : null}
      {legende ? <Text style={{ fontFamily: polices.moyen, fontSize: Math.max(10, taille * 0.09), color: couleurs.texteDoux, marginTop: -2 }}>{legende}</Text> : null}
    </View>
  );
}
