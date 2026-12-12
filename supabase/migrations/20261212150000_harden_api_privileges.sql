-- ====================== HARDEN DATA API PRIVILEGES ====================== --
-- Tutto l'accesso ai dati passa dalle Edge Functions, che usano la connessione
-- diretta (SUPABASE_DB_URL, ruolo postgres) o la service_role. I ruoli del Data
-- API (`anon`, `authenticated`) non hanno motivo di toccare queste tabelle e
-- funzioni: finora li fermava solo la RLS, ora anche i privilegi.

-- ====== check_rate_limit ====== --
-- SECURITY DEFINER ed esposta come /rest/v1/rpc/check_rate_limit: chiunque con la
-- anon key (pubblica) poteva incrementare qualunque chiave, per esempio esaurire
-- `magic-link:global` e bloccare il login admin o il form newsletter.
-- In Postgres EXECUTE è concesso a PUBLIC di default, quindi va revocato anche lì.
revoke execute on function public.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer)
  to service_role;

-- ====== Table grants ====== --
-- RLS attiva e nessuna policy: oggi nessuna riga è leggibile. Revocare i GRANT
-- evita che una RLS disattivata per errore esponga iscritti e broadcast.
revoke all on table public.subscribers from anon, authenticated;
revoke all on table public.broadcasts from anon, authenticated;
revoke all on table public.rate_limits from anon, authenticated;

-- ====== set_updated_at ====== --
-- Funzione trigger: search_path fisso (advisor 0011) e non invocabile via RPC.
alter function public.set_updated_at() set search_path = public, pg_temp;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ====================== STORAGE: broadcast-images ====================== --
-- Prima: qualunque utente autenticato poteva caricare file di qualsiasi tipo e
-- dimensione in un bucket pubblico, e chiunque poteva elencarne il contenuto via
-- API. Ora scrive solo l'admin (con aal2 se ha attivato la 2FA), solo immagini.

-- Helper in uno schema NON esposto dal Data API. SECURITY DEFINER perché il
-- ruolo `authenticated` non può leggere auth.mfa_factors.
-- L'email admin è la stessa di ADMIN_EMAIL (già pubblica in send-magic-link).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(auth.jwt() ->> 'email', '') = 'management@lacco.it'
    and (
      coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      )
    );
$$;

revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

update storage.buckets
set
  file_size_limit = 20971520, -- 20 MB (il file più grande caricato finora è ~15 MB)
  allowed_mime_types = array[
    'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'
  ]
where id = 'broadcast-images';

drop policy if exists "auth_upload_broadcast_images" on storage.objects;
create policy "admin_upload_broadcast_images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'broadcast-images' and private.is_admin());

-- Il bucket è pubblico: gli URL /object/public/... funzionano senza policy.
-- La policy di SELECT serviva solo a elencare/scaricare via API, cioè a far
-- enumerare a chiunque tutte le immagini caricate.
drop policy if exists "public_read_broadcast_images" on storage.objects;
