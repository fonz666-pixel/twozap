-- E-mails : logo officiel Twozap en en-tête (servi par le site : /logo-email.png) et orange du logo.
create or replace function interne.email_html(p_titre text, p_texte text, p_bouton text default 'Ouvrir l''appli', p_chemin text default '/')
returns text language sql stable security definer set search_path to 'public' as $$
  select '<div style="background:#110B08;padding:24px;font-family:Arial,sans-serif">'
      || '<div style="max-width:520px;margin:auto;background:#1C1511;border-radius:18px;padding:28px;color:#F3EAE1">'
      || '<div style="text-align:center"><img src="' || coalesce((select valeur #>> '{}' from reglages where cle = 'site_url'), '')
      || '/logo-email.png" width="140" alt="Twozap Sports Coaching" style="width:140px;height:auto;border:0;color:#EF771E;font-size:24px;font-weight:900"></div>'
      || '<h1 style="font-size:22px;color:#FFFFFF;margin:18px 0 8px">' || p_titre || '</h1>'
      || '<div style="font-size:15px;line-height:1.5;color:#F3EAE1">' || p_texte || '</div>'
      || '<a href="' || coalesce((select valeur #>> '{}' from reglages where cle = 'site_url'), '') || p_chemin
      || '" style="display:inline-block;margin-top:22px;background:#EF771E;color:#1A0D05;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">'
      || p_bouton || '</a>'
      || '<p style="font-size:12px;color:#A8988B;margin-top:26px">Twozap · Coaching sportif de Patrice et Christophe Zapata</p>'
      || '</div></div>'
$$;
