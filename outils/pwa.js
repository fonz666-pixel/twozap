// Après l'export web : ajoute à dist/index.html le manifeste et les icônes d'installation
// (écran d'accueil Android et iPhone). Les fichiers viennent de public/ (copiés par Expo).
const fs = require('fs');
const f = 'dist/index.html';
let h = fs.readFileSync(f, 'utf8');
const liens = [
  '<link rel="manifest" href="/manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="/icones/apple-touch-icon.png">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="Twozap">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
].join('\n');
if (!h.includes('rel="manifest"')) h = h.replace('</head>', liens + '\n</head>');
h = h.replace(/<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#110B08">');
h = h.replace('<html lang="en">', '<html lang="fr">');
fs.writeFileSync(f, h);
console.log('PWA : manifeste et icônes ajoutés à', f);
