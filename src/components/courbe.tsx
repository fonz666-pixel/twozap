import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { dateCourte, nombre } from '@/lib/format';
import { couleurs } from '@/theme';

export type Point = { date: string; valeur: number };

/**
 * Courbe simple (web et mobile) : une série de valeurs dans le temps.
 * Dessinée avec react-native-svg, sans bibliothèque de graphiques en plus.
 */
export function Courbe({ points, unite, hauteur = 150, couleur = couleurs.primaireFonce }: {
  points: Point[];
  unite?: string;
  hauteur?: number;
  couleur?: string;
}) {
  const [largeur, setLargeur] = useState(0);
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
  const chemin = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.valeur).toFixed(1)}`).join(' ');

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
          <Path d={chemin} stroke={couleur} strokeWidth={2.5} fill="none" />
          {pts.map((p) => (
            <Circle key={p.date} cx={x(p.date)} cy={y(p.valeur)} r={4} fill={couleurs.carte} stroke={couleur} strokeWidth={2} />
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
