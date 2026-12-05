import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Bouton, Carte, Champ, Choix, Ecran, lireNombre, SousTitre, Texte } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

type Def = { type?: string; test?: string; libelle: string; unite: string };
type TypeBilan = 'initial' | 'mensuel' | 'trimestriel' | 'ponctuel';

/**
 * Saisie d'un bilan : mesures, tests physiques, test VO2 max.
 * Les champs proposés viennent des réglages (mesures_bilan, tests_bilan).
 */
export default function SaisieBilan() {
  const { id, initial } = useLocalSearchParams<{ id: string; initial?: string }>();
  const { donnees: d, erreur: erreurChargement, chargement } = useChargement(async () => {
    const [reglages, adherent, nb] = await Promise.all([
      lireReglages(),
      supabase.from('adherents').select('profile:profiles!adherents_profile_id_fkey(prenom, nom)').eq('id', id).single().then(verifier),
      supabase.from('assessments').select('id', { count: 'exact', head: true }).eq('adherent_id', id),
    ]);
    return { mesures: reglages.mesures_bilan as Def[], tests: (reglages.tests_bilan as Def[]).filter((t) => t.test !== 'vo2max'),
             nom: `${(adherent as any).profile.prenom} ${(adherent as any).profile.nom}`, aucunBilan: (nb.count ?? 0) === 0 };
  }, [id]);

  const [type, setType] = useState<TypeBilan | null>(null);
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [vo2, setVo2] = useState({ vo2max: '', fc_repos: '', fc_max: '' });
  const [notes, setNotes] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  // Bilan initial obligatoire : proposé par défaut si l'adhérent n'en a aucun.
  const typeEffectif: TypeBilan = type ?? (initial || d?.aucunBilan ? 'initial' : 'mensuel');
  const maj = (k: string) => (v: string) => setValeurs({ ...valeurs, [k]: v });

  async function enregistrer() {
    setErreur(null);
    const mesures: Record<string, number> = {};
    const tests: Record<string, number> = {};
    for (const [k, v] of Object.entries(valeurs)) {
      if (!v.trim()) continue;
      const n = lireNombre(v);
      if (n === null) return setErreur(`Valeur incorrecte : « ${v} »`);
      if (d!.mesures.some((m) => m.type === k)) mesures[k] = n; else tests[k] = n;
    }
    const v = { vo2max: lireNombre(vo2.vo2max), fc_repos: lireNombre(vo2.fc_repos), fc_max: lireNombre(vo2.fc_max) };
    if (!Object.keys(mesures).length && !Object.keys(tests).length && v.vo2max === null && v.fc_max === null) {
      return setErreur('Saisissez au moins une valeur.');
    }
    setEnvoi(true);
    const r = await supabase.rpc('enregistrer_bilan', {
      p: { adherent_id: id, type: typeEffectif, notes: notes || null, mesures, tests, vo2: v },
    });
    setEnvoi(false);
    if (r.error) return setErreur(r.error.message);
    // Retour sur la fiche (relue automatiquement) ; après une création d'adhérent, la fiche n'est pas encore ouverte.
    if (initial) router.replace({ pathname: '/coach/adherent/[id]', params: { id } });
    else router.back();
  }

  return (
    <Ecran titre="Nouveau bilan" sousTitre={d?.nom} chargement={chargement && !d} erreur={erreurChargement}>
      <Bouton titre="← Annuler" variante="contour" onPress={() => router.back()} style={{ marginBottom: espace.l }} />
      {d ? (
        <>
          <Carte>
            <Choix<TypeBilan> libelle="Type de bilan" valeur={typeEffectif} onChange={setType}
              options={[['initial', 'Initial'], ['mensuel', 'Mensuel'], ['trimestriel', 'Trimestriel'], ['ponctuel', 'Ponctuel']]} />
            <Texte doux petit>Les résultats InBody peuvent aussi être importés depuis le fichier de Lookin'Body 120.</Texte>
          </Carte>

          <SousTitre>Mesures</SousTitre>
          <Carte>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espace.m }}>
              {d.mesures.map((m) => (
                <Champ key={m.type} libelle={m.libelle} unite={m.unite} valeur={valeurs[m.type!] ?? ''}
                  onChange={maj(m.type!)} clavier="decimal-pad" style={{ width: '47%' }} />
              ))}
            </View>
          </Carte>

          <SousTitre>Tests physiques</SousTitre>
          <Carte>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espace.m }}>
              {d.tests.map((t) => (
                <Champ key={t.test} libelle={t.libelle} unite={t.unite} valeur={valeurs[t.test!] ?? ''}
                  onChange={maj(t.test!)} clavier="decimal-pad" style={{ width: '47%' }} />
              ))}
            </View>
          </Carte>

          <SousTitre>Test VO2 max (optionnel)</SousTitre>
          <Carte>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espace.m }}>
              <Champ libelle="VO2 max" unite="ml/kg/min" valeur={vo2.vo2max} onChange={(x) => setVo2({ ...vo2, vo2max: x })} clavier="decimal-pad" style={{ width: '47%' }} />
              <Champ libelle="FC de repos" unite="bpm" valeur={vo2.fc_repos} onChange={(x) => setVo2({ ...vo2, fc_repos: x })} clavier="numeric" style={{ width: '47%' }} />
              <Champ libelle="FC max" unite="bpm" valeur={vo2.fc_max} onChange={(x) => setVo2({ ...vo2, fc_max: x })} clavier="numeric" style={{ width: '47%' }} />
            </View>
            <Texte doux petit>Avec la FC de repos et la FC max, les 5 zones de fréquence cardiaque sont calculées automatiquement.</Texte>
          </Carte>

          <Champ libelle="Notes du coach" valeur={notes} onChange={setNotes} />
          {erreur ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.m }}>{erreur}</Texte> : null}
          <Bouton titre={envoi ? 'Enregistrement…' : 'Enregistrer le bilan'} onPress={enregistrer} desactive={envoi} />
        </>
      ) : null}
    </Ecran>
  );
}
