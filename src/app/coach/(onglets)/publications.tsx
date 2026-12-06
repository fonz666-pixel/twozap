import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActionsEdition, ChoixVisuel, versFr, versIso, ZoneTexte } from '@/components/edition';
import { MediaVue } from '@/components/media';
import { Bouton, Carte, Champ, Choix, Ecran, Ligne, Pastille, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const CIBLES: [string, string][] = [
  ['tous', 'Tous'], ['performance', 'Performance'], ['bien_etre', 'Bien-être'],
  ['carnet_bientot_vide', 'Carnet bientôt vide'], ['nouveaux', 'Nouveaux'], ['inactifs', 'Inactifs'],
];
const THEMES: [string, string][] = [['actus', 'Actus'], ['technique', 'Technique'], ['recuperation', 'Récupération'], ['nutrition', 'Nutrition']];
const TYPES: [string, string][] = [['photo', 'Photo'], ['video', 'Vidéo'], ['article', 'Article']];
const nom = (l: [string, string][], k: string) => l.find(([c]) => c === k)?.[1] ?? k;
const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Publications : actus (photos, vidéos, articles), promos et accès aux stages. Visible des adhérents dès l'enregistrement. */
export default function Publications() {
  const [onglet, setOnglet] = useState<'promos' | 'actus'>('actus');
  const [promo, setPromo] = useState<any | null>(null);
  const [contenu, setContenu] = useState<any | null>(null);
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [promos, contenus, evts, demandes] = await Promise.all([
      supabase.from('promotions').select('*').order('debut', { ascending: false }).then(verifier),
      supabase.from('contents').select('*').order('publie_le', { ascending: false }).then(verifier),
      supabase.from('evenements').select('id').eq('actif', true).then(verifier),
      supabase.from('inscriptions_evenement').select('id').eq('statut', 'nouvelle').then(verifier),
    ]);
    return { promos: promos as any[], contenus: contenus as any[], nbEvts: (evts as any[]).length, nbDemandes: (demandes as any[]).length };
  }, []);
  const jour = aujourdhui();

  if (promo) return <EditionPromo p={promo} fermer={() => { setPromo(null); recharger(); }} />;
  if (contenu) return <EditionContenu c={contenu} fermer={() => { setContenu(null); recharger(); }} />;

  return (
    <Ecran titre="Publications" sousTitre="Ce que voient les adhérents sur leur accueil" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <Carte accent={couleurs.jaune} onPress={() => router.push('/coach/evenements')}>
            <Ligne libelle="Stages, ateliers et team building" valeur={d.nbDemandes ? <Pastille texte={`${d.nbDemandes} à traiter`} couleur={couleurs.rouge} /> : ''} />
            <Texte doux petit>{d.nbEvts} offre{d.nbEvts > 1 ? 's' : ''} en ligne · inscriptions et demandes des entreprises</Texte>
          </Carte>

          <Choix libelle="" options={[['actus', 'Actus et vidéos'], ['promos', 'Promos']]} valeur={onglet} onChange={setOnglet} />

          {onglet === 'actus' ? (
            <>
              <Bouton titre="+ Nouvelle actu (photo, vidéo, article)" onPress={() => setContenu({ type: 'photo', theme: 'actus', titre: '', mis_en_avant: false })} />
              {d.contenus.length === 0 ? <Vide>Aucune actu pour l'instant.</Vide> : null}
              {d.contenus.map((c) => (
                <Carte key={c.id} onPress={() => setContenu(c)} style={{ marginTop: espace.m }}>
                  {c.visuel_url || c.url ? <View pointerEvents="none"><MediaVue url={c.visuel_url || c.url} hauteur={150} /></View> : null}
                  <Ligne libelle={`${nom(TYPES, c.type)} · ${nom(THEMES, c.theme)}`} valeur={c.mis_en_avant ? <Pastille texte="À la une" couleur={couleurs.primaire} /> : ''} style={{ marginTop: espace.s }} />
                  <Texte gras>{c.titre}</Texte>
                  <Texte doux petit>Publié le {dateCourte(c.publie_le)} · toucher pour modifier</Texte>
                </Carte>
              ))}
            </>
          ) : (
            <>
              <Bouton titre="+ Nouvelle promo" onPress={() => setPromo({ titre: '', cible: 'tous', actif: true, debut: jour, fin: jour })} />
              {d.promos.length === 0 ? <Vide>Aucune promo.</Vide> : null}
              {d.promos.map((p) => {
                const enCours = p.actif && p.debut <= jour && p.fin >= jour;
                return (
                  <Carte key={p.id} accent={enCours ? couleurs.vert : couleurs.bordure} onPress={() => setPromo(p)} style={{ marginTop: espace.m }}>
                    {p.visuel_url ? <MediaVue url={p.visuel_url} hauteur={110} /> : null}
                    <Ligne libelle={p.titre} valeur={<Pastille texte={enCours ? 'En ligne' : p.actif ? 'Hors dates' : 'Masquée'} couleur={enCours ? couleurs.vert : couleurs.texteDoux} />} style={{ marginTop: p.visuel_url ? espace.s : 0 }} />
                    {p.texte ? <Texte doux petit>{p.texte}</Texte> : null}
                    <Texte doux petit>Du {dateCourte(p.debut)} au {dateCourte(p.fin)} · {nom(CIBLES, p.cible)}{p.code ? ` · code ${p.code}` : ''}</Texte>
                  </Carte>
                );
              })}
            </>
          )}
        </>
      ) : null}
    </Ecran>
  );
}

function EditionPromo({ p, fermer }: { p: any; fermer: () => void }) {
  const [f, setF] = useState({
    titre: p.titre ?? '', texte: p.texte ?? '', visuel_url: p.visuel_url ?? '', debut: versFr(p.debut), fin: versFr(p.fin),
    cible: p.cible ?? 'tous', code: p.code ?? '', remise: p.remise_pct ? String(p.remise_pct) : '', lien: p.lien ?? '', actif: p.actif !== false,
  });
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const maj = (k: string) => (v: any) => setF({ ...f, [k]: v });

  async function enregistrer() {
    const debut = versIso(f.debut), fin = versIso(f.fin);
    if (!f.titre.trim()) return setMessage('Le titre est obligatoire.');
    if (!debut || !fin) return setMessage('Dates au format JJ/MM/AAAA.');
    if (fin < debut) return setMessage('La fin est avant le début.');
    const remise = f.remise.trim() ? Number(f.remise.replace(',', '.')) : null;
    if (remise != null && (Number.isNaN(remise) || remise < 0 || remise > 100)) return setMessage('Remise entre 0 et 100 %.');
    const v = { titre: f.titre.trim(), texte: f.texte.trim() || null, visuel_url: f.visuel_url || null, debut, fin, cible: f.cible,
      code: f.code.trim() || null, remise_pct: remise, lien: f.lien.trim() || null, actif: f.actif };
    setEnvoi(true);
    const { error } = p.id ? await supabase.from('promotions').update(v).eq('id', p.id) : await supabase.from('promotions').insert(v);
    setEnvoi(false);
    if (error) return setMessage(error.message);
    fermer();
  }
  async function supprimer() {
    const { error } = await supabase.from('promotions').delete().eq('id', p.id);
    if (error) return setMessage(error.message);
    fermer();
  }

  return (
    <Ecran titre={p.id ? 'Modifier la promo' : 'Nouvelle promo'} sousTitre="Visible sur l'accueil des adhérents ciblés, entre les deux dates">
      <Champ libelle="Titre *" valeur={f.titre} onChange={maj('titre')} placeholder="ex. -20 % sur le carnet 20 séances" />
      <ZoneTexte libelle="Texte" valeur={f.texte} onChange={maj('texte')} placeholder="Ce que l'adhérent doit savoir" />
      <SousTitre>Visuel</SousTitre>
      <ChoixVisuel url={f.visuel_url} onChange={maj('visuel_url')} genre="image" dossier="promos" />
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Champ libelle="Du" valeur={f.debut} onChange={maj('debut')} placeholder="JJ/MM/AAAA" style={{ flex: 1 }} />
        <Champ libelle="Au" valeur={f.fin} onChange={maj('fin')} placeholder="JJ/MM/AAAA" style={{ flex: 1 }} />
      </View>
      <Choix libelle="Pour qui ?" options={CIBLES} valeur={f.cible} onChange={maj('cible')} />
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Champ libelle="Code promo" valeur={f.code} onChange={maj('code')} placeholder="NOEL26" style={{ flex: 1 }} />
        <Champ libelle="Remise" unite="%" valeur={f.remise} onChange={maj('remise')} clavier="numeric" style={{ flex: 1 }} />
      </View>
      <Champ libelle="Lien (facultatif)" valeur={f.lien} onChange={maj('lien')} placeholder="https://…" />
      <Choix libelle="Affichage" options={[['oui', 'En ligne'], ['non', 'Masquée']]} valeur={f.actif ? 'oui' : 'non'} onChange={(v) => maj('actif')(v === 'oui')} />
      <ActionsEdition envoi={envoi} enregistrer={enregistrer} fermer={fermer} supprimer={p.id ? supprimer : undefined} message={message} />
    </Ecran>
  );
}

function EditionContenu({ c, fermer }: { c: any; fermer: () => void }) {
  const [f, setF] = useState({
    type: c.type ?? 'photo', theme: c.theme ?? 'actus', titre: c.titre ?? '', resume: c.resume ?? '', texte: c.texte ?? '',
    media: c.visuel_url ?? '', lien: c.url ?? '', une: !!c.mis_en_avant,
  });
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const maj = (k: string) => (v: any) => setF({ ...f, [k]: v });

  async function enregistrer() {
    if (!f.titre.trim()) return setMessage('Le titre est obligatoire.');
    if (f.type === 'video' && !f.media && !f.lien.trim()) return setMessage('Ajoutez la vidéo ou collez son lien (YouTube…).');
    if (f.type === 'photo' && !f.media) return setMessage('Ajoutez la photo.');
    const v = { type: f.type, theme: f.theme, titre: f.titre.trim(), resume: f.resume.trim() || null, texte: f.texte.trim() || null,
      visuel_url: f.media || null, url: f.lien.trim() || null, mis_en_avant: f.une };
    setEnvoi(true);
    if (f.une) await supabase.from('contents').update({ mis_en_avant: false }).eq('mis_en_avant', true);   // une seule « à la une »
    const { error } = c.id ? await supabase.from('contents').update(v).eq('id', c.id) : await supabase.from('contents').insert(v);
    setEnvoi(false);
    if (error) return setMessage(error.message);
    fermer();
  }
  async function supprimer() {
    const { error } = await supabase.from('contents').delete().eq('id', c.id);
    if (error) return setMessage(error.message);
    fermer();
  }

  return (
    <Ecran titre={c.id ? 'Modifier l\'actu' : 'Nouvelle actu'} sousTitre="Photo de la salle, vidéo d'exercice, conseil nutrition…">
      <Choix libelle="Type" options={TYPES} valeur={f.type} onChange={maj('type')} />
      <Choix libelle="Thème" options={THEMES} valeur={f.theme} onChange={maj('theme')} />
      <Champ libelle="Titre *" valeur={f.titre} onChange={maj('titre')} />
      <SousTitre>{f.type === 'video' ? 'Vidéo' : 'Photo'}</SousTitre>
      <ChoixVisuel url={f.media} onChange={maj('media')} genre={f.type === 'video' ? 'tous' : 'image'} dossier="actus" />
      {f.type !== 'photo' ? (
        <Champ libelle={f.type === 'video' ? 'Ou lien YouTube / Vimeo' : 'Lien (facultatif)'} valeur={f.lien} onChange={maj('lien')} placeholder="https://…" />
      ) : null}
      <Champ libelle="Résumé (une phrase)" valeur={f.resume} onChange={maj('resume')} />
      {f.type === 'article' ? <ZoneTexte libelle="Texte de l'article" valeur={f.texte} onChange={maj('texte')} /> : null}
      <Choix libelle="À la une de l'accueil" options={[['non', 'Non'], ['oui', 'Oui']]} valeur={f.une ? 'oui' : 'non'} onChange={(v) => maj('une')(v === 'oui')} />
      <ActionsEdition envoi={envoi} enregistrer={enregistrer} fermer={fermer} supprimer={c.id ? supprimer : undefined} message={message} />
    </Ecran>
  );
}
