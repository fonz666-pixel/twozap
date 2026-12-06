import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

export type Role = 'adherent' | 'coach' | 'admin';

export type Profil = {
  id: string;
  role: Role;
  prenom: string | null;
  nom: string | null;
  email: string | null;
  sexe?: string | null;
};

type Etat = {
  chargement: boolean;
  session: Session | null;
  profil: Profil | null;
  /** id de la fiche adhérent (null pour un coach) */
  adherentId: string | null;
  deconnexion: () => Promise<void>;
};

const Contexte = createContext<Etat | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profil, setProfil] = useState<Profil | null>(null);
  const [adherentId, setAdherentId] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Charge le profil (et donc le rôle) à chaque changement de session.
  useEffect(() => {
    let annule = false;
    async function charger() {
      setChargement(true);
      if (!session) {
        setProfil(null);
        setAdherentId(null);
        setChargement(false);
        return;
      }
      const uid = session.user.id;
      const [{ data: p }, { data: a }] = await Promise.all([
        supabase.from('profiles').select('id, role, prenom, nom, email, sexe').eq('id', uid).single(),
        supabase.from('adherents').select('id').eq('profile_id', uid).maybeSingle(),
      ]);
      if (annule) return;
      setProfil((p as Profil) ?? null);
      setAdherentId(a?.id ?? null);
      setChargement(false);
    }
    charger();
    return () => {
      annule = true;
    };
  }, [session]);

  const deconnexion = async () => {
    await supabase.auth.signOut();
  };

  return (
    <Contexte.Provider value={{ chargement, session, profil, adherentId, deconnexion }}>
      {children}
    </Contexte.Provider>
  );
}

export function useSession() {
  const c = useContext(Contexte);
  if (!c) throw new Error('useSession doit être utilisé dans SessionProvider');
  return c;
}

/** Le coach et l'admin ont accès à l'espace de gestion. */
export const estStaff = (role?: Role | null) => role === 'coach' || role === 'admin';
