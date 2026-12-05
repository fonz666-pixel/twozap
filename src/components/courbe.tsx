import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { useId } from 'react';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { dateCourte, nombre } from '@/lib/format';
import { couleurs } from '@/theme';

export type Point = { date: string; valeur: number };

/**
 * Courbe simple (web et mobile) : une série de valeurs dans le temps.
 * Dessinée avec react-native-svg, sans bibliothèque de graphiques en plus.
 */
export function Courbe({ points, unite, hauteur = 150, couleur = couleurs.primaire }: {
  points: Point[];
  unite?: string;
  hauteur?: number;
  couleur?: string;
}) {
  const [largeur, setLargeur] = useState(0);
  const idDegrade = 'c' + useId().replace(/:/g, '');
  const surMesure = (e: LayoutChangeEvent) => setLargeur(e.nativeEvent.layout.width);

  const marge = { g: 36, d: 12, h: 14, b: 22 };
  const pts = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const valeurs = pts.map((p) => p.valeur);
  let min = Math.min(...valeurs);
  let max = Math.max(...valeurs);
  if (min === max) { min -= 1; max += 1; }
  const ecart = (max - min) * 0.15;
  min -= ecart; max += ecart;

  const t0 = pts.length ? new Date(pts[0].date).getTime() : 0;
  const t1 = pts.length ? new Date(pts[pts.length - 1].date).getTime() : 1;
  const x = (d: string) => marge.g + ((new Date(d).getTime() - t0) / Math.max(t1 - t0, 1)) * (largeur - marge.g - marge.d);
  const y = (v: number) => marge.h + (1 - (v - min) / (max - min)) * (hauteur - marge.h - marge.b);
  // Tracé adouci (courbe de Bézier entre les points) et zone remplie en dégradé sous la courbe.
  const xy = pts.map((p) => [x(p.date), y(p.valeur)] as const);
  const chemin = xy.map(([a, b], i) => {
    if (!i) return `M${a.toFixed(1)},${b.toFixed(1)}`;
    const [pa, pb] = xy[i - 1]; const mx = (pa + a) / 2;
    return `C${mx.toFixed(1)},${pb.toFixed(1)} ${mx.toFixed(1)},${b.toFixed(1)} ${a.toFixed(1)},${b.toFixed(1)}`;
  }).join(' ');
  const bas = hauteur - marge.b;
  const zone = xy.length ? `${chemin} L${xy[xy.length - 1][0].toFixed(1)},${bas} L${xy[0][0].toFixed(1)},${bas} Z` : '';
  const dense = pts.length > 12;

  return (
    <View onLayout={surMesure} style={{ height: hauteur }}>
      {largeur > 0 && pts.length > 0 ? (
        <Svg width={largeur} height={hauteur}>
          {[max - ecart, (min + max) / 2, min + ecart].map((v) => (
            <Line key={v} x1={marge.g} x2={largeur - marge.d} y1={y(v)} y2={y(v)} stroke={couleurs.bordure} strokeWidth={1} />
          ))}
          {[max - ecart, min + ecart].map((v) => (
            <SvgText key={'t' + v} x={marge.g - 4} y={y(v) + 4} fontSize={10} fill={couleurs.texteDoux} textAnchor="end">
              {nombre(v)}
            </SvgText>
          ))}
          <Defs>
            <LinearGradient id={idDegrade} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={couleur} stopOpacity={0.35} />
              <Stop offset="1" stopColor={couleur} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={zone} fill={`url(#${idDegrade})`} />
          <Path d={chemin} stroke={couleur} strokeWidth={2.5} fill="none" strokeLinecap="round" />
          {(dense ? pts.slice(-1) : pts).map((p) => (
            <Circle key={p.date} cx={x(p.date)} cy={y(p.valeur)} r={dense ? 5 : 4} fill={dense ? couleur : couleurs.carte} stroke={couleur} strokeWidth={2} />
          ))}
          <SvgText x={marge.g} y={hauteur - 6} fontSize={10} fill={couleurs.texteDoux}>{dateCourte(pts[0].date)}</SvgText>
          <SvgText x={largeur - marge.d} y={hauteur - 6} fontSize={10} fill={couleurs.texteDoux} textAnchor="end">
            {dateCourte(pts[pts.length - 1].date)}
          </SvgText>
          {unite ? (
            <SvgText x={largeur - marge.d} y={10} fontSize={10} fill={couleurs.texteDoux} textAnchor="end">{unite}</SvgText>
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}
