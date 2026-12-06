import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Choix, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { synthetiser, type Constat } from '@/metier/synthese';
import { couleurs, espace } from '@/theme';

const date = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

function Liste({ titre, couleur, items, court }: { titre: string; couleur: string; items: Constat[]; court?: boolean }) {
  if (!items.length) return null;
  if (court) items = items.slice(0, 2);
  return (
    <View style={{ marginTop: espace.m }}>
      <Texte petit gras style={{ color: couleur, textTransform: 'uppercase', letterSpacing: 1 }}>{titre}</Texte>
      {items.map((c) => (
        <View key={c.texte} style={{ flexDirection: 'row', gap: espace.s, marginTop: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: couleur, marginTop: 7 }} />
          <View style={{ flex: 1 }}>
            <Texte>{c.texte}</Texte>
            {c.detail && !court ? <Texte doux petit>{c.detail}</Texte> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * « Où en est … » : lecture automatique des bilans (points forts, axes de progrès, à surveiller, derniers tests)
 * et avis du coach (modifiable par les coachs, lu par l'adhérent s'il est visible).
 */
export function SyntheseBilans({ adherentId, prenom, sexe, bilans, mesures, coach, court }: {
  adherentId: string; prenom: string; sexe?: string | null; bilans: any[]; mesures: any[]; coach?: boolean;
  /** Version courte (écran de l'adhérent) : la phrase, puis deux points au plus par rubrique, sans détail. */
  court?: boolean;
}) {
  const s = synthetiser(bilans, mesures, sexe);
  const { donnees: avis, recharger } = useChargement(async () =>
    (await supabase.from('analyses_coach').select('*, coach:profiles(prenom)').eq('adherent_id', adherentId).maybeSingle().then(verifier)) as any, [adherentId]);
  const [form, setForm] = useState<{ avis: string; priorites: string; prochain: string; visible: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { setForm(null); }, [adherentId]);

  function ouvrir() {
    const p = avis?.prochain_bilan?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    setErreur(null);
    setForm({ avis: avis?.avis ?? '', priorites: avis?.priorites ?? '', prochain: p ? `${p[3]}/${p[2]}/${p[1]}` : '', visible: avis?.visible_adherent === false ? 'non' : 'oui' });
  }

  async function enregistrer() {
    if (!form) return;
    let prochain: string | null = null;
    if (form.prochain.trim()) {
      const m = form.prochain.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!m) return setErreur('Date du prochain bilan au format JJ/MM/AAAA.');
      prochain = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('analyses_coach').upsert({
      adherent_id: adherentId, avis: form.avis.trim() || null, priorites: form.priorites.trim() || null,
      prochain_bilan: prochain, visible_adherent: form.visible === 'oui', coach_id: u.user?.id, maj_le: new Date().toISOString(),
    });
    if (error) return setErreur(error.message);
    setForm(null); recharger();
  }

  const priorites = (avis?.priorites ?? '').split('\n').map((x: string) => x.replace(/^[-•\s]+/, '').trim()).filter(Boolean);

  return (
    <>
      <SousTitre>{coach ? `Où en est ${prenom}` : court ? 'En bref' : 'Où j\'en suis'}</SousTitre>
      <Carte accent={couleurs.primaire}>
        <Texte gras style={{ fontSize: 17 }}>{s.resume}</Texte>
        {s.dernierBilan ? <Texte doux petit>D'après le bilan du {date(s.dernierBilan)}</Texte> : null}
        <Liste titre="Points forts" couleur={couleurs.vert} items={s.forts} court={court} />
        <Liste titre="Axes de progrès" couleur={couleurs.orange} items={s.axes} court={court} />
        <Liste titre="À surveiller" couleur={couleurs.rouge} items={s.vigilance} court={court} />
        {s.tests.length && !court ? (
          <View style={{ marginTop: espace.m }}>
            <Texte petit gras style={{ color: couleurs.texteDoux, textTransform: 'uppercase', letterSpacing: 1 }}>Derniers tests</Texte>
            {s.tests.map((t) => (
              <Texte key={t.categorie} doux petit style={{ marginTop: 4 }}>
                <Texte petit gras>{t.libelle}</Texte> · {date(t.date)}{t.resultat ? ` · ${t.resultat}` : ''}
              </Texte>
            ))}
          </View>
        ) : null}
        <Texte doux petit style={{ marginTop: espace.m, fontStyle: 'italic' }}>
          {court ? 'Lecture automatique, à compléter par votre coach.' : 'Lecture automatique d\'après les repères des rapports. Elle ne remplace pas l\'avis d\'un professionnel de santé.'}
        </Texte>
      </Carte>

      {/* Avis du coach */}
      {form ? (
        <Carte accent={couleurs.jaune}>
          <Champ libelle="Votre analyse" valeur={form.avis} onChange={(v) => setForm({ ...form, avis: v })} placeholder="Où en est l'adhérent, ce qui marche, ce qu'on change" />
          <Champ libelle="Priorités (une par ligne)" valeur={form.priorites} onChange={(v) => setForm({ ...form, priorites: v })} placeholder="ex. 2 séances cardio par semaine" />
          <Champ libelle="Prochain bilan" valeur={form.prochain} onChange={(v) => setForm({ ...form, prochain: v })} placeholder="JJ/MM/AAAA" />
          <Choix libelle="Visible par l'adhérent" valeur={form.visible} onChange={(v) => setForm({ ...form, visible: v })} options={[['oui', 'Oui'], ['non', 'Non, notes internes']]} />
          {erreur ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.s }}>{erreur}</Texte> : null}
          <View style={{ flexDirection: 'row', gap: espace.s }}>
            <Bouton titre="Enregistrer" onPress={enregistrer} style={{ flex: 1 }} />
            <Bouton titre="Annuler" variante="contour" onPress={() => setForm(null)} style={{ flex: 1 }} />
          </View>
        </Carte>
      ) : avis?.avis || priorites.length ? (
        <Carte accent={couleurs.jaune}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Texte petit gras style={{ color: couleurs.jaune, textTransform: 'uppercase', letterSpacing: 1 }}>
              L'avis de {avis.coach?.prenom ?? 'votre coach'}
            </Texte>
            {coach ? <Pressable onPress={ouvrir}><Texte petit style={{ color: couleurs.primaire }}>Modifier</Texte></Pressable> : null}
          </View>
          {avis.avis ? <Texte style={{ marginTop: espace.s }}>{avis.avis}</Texte> : null}
          {priorites.length ? (
            <View style={{ marginTop: espace.s }}>
              {priorites.map((p: string, i: number) => <Texte key={i}>{i + 1}. {p}</Texte>)}
            </View>
          ) : null}
          {avis.prochain_bilan ? <Texte doux petit style={{ marginTop: espace.s }}>Prochain bilan : {date(avis.prochain_bilan)}</Texte> : null}
          {coach && !avis.visible_adherent ? <Texte doux petit>Notes internes : non visibles par l'adhérent.</Texte> : null}
        </Carte>
      ) : coach ? (
        <Bouton titre="+ Ajouter mon analyse et les priorités" variante="contour" onPress={ouvrir} style={{ marginBottom: espace.m }} />
      ) : null}
    </>
  );
}
