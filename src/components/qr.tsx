import QRCode from 'qrcode';
import Svg, { Path, Rect } from 'react-native-svg';

import { couleurs } from '@/theme';

/** QR code dessiné en SVG (aucune image, aucun service extérieur : le contenu ne quitte pas l'appareil). */
export function QrCode({ valeur, taille = 220 }: { valeur: string; taille?: number }) {
  const qr = QRCode.create(valeur, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const marge = 2;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(x, y)) d += `M${x + marge} ${y + marge}h1v1h-1z`;
    }
  }
  const t = n + marge * 2;
  return (
    <Svg width={taille} height={taille} viewBox={`0 0 ${t} ${t}`}>
      <Rect x={0} y={0} width={t} height={t} fill="#FFFFFF" />
      <Path d={d} fill={couleurs.marron} />
    </Svg>
  );
}
