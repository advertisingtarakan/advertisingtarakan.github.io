-- Run once in Supabase SQL Editor as project owner. Safe to rerun.
begin;
create table if not exists public.warranty_staff (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.warranty_state (
  id integer primary key check (id=1),
  revision bigint not null default 0,
  sequence bigint not null default 1 check(sequence between 1 and 999999999),
  settings jsonb check(settings is null or jsonb_typeof(settings)='object'),
  records jsonb not null default '[]'::jsonb check(jsonb_typeof(records)='array'),
  updated_at timestamptz not null default now()
);
insert into public.warranty_state(id) values(1) on conflict do nothing;
alter table public.warranty_staff enable row level security;
alter table public.warranty_state enable row level security;
revoke all on public.warranty_staff, public.warranty_state from public, anon, authenticated;
grant select on public.warranty_state to authenticated;
create or replace function public.is_warranty_staff() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.warranty_staff where user_id=auth.uid());
$$;
revoke all on function public.is_warranty_staff() from public, anon, authenticated;
grant execute on function public.is_warranty_staff() to authenticated;
drop policy if exists warranty_staff_read on public.warranty_state;
create policy warranty_staff_read on public.warranty_state for select to authenticated using(public.is_warranty_staff());
create or replace function public.warranty_commit(p_expected bigint,p_op text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.warranty_state%rowtype; r jsonb; incoming jsonb; n bigint; number_text text; months text[]:=array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']; finished date;
begin
 if not public.is_warranty_staff() then raise exception 'Akses staf ditolak'; end if;
 select * into s from public.warranty_state where id=1 for update;
 if s.revision<>p_expected then raise exception 'Data berubah di perangkat lain. Muat ulang halaman sebelum menyimpan.'; end if;
 case p_op
 when 'settings' then
   if jsonb_typeof(p_payload) is distinct from 'object' or jsonb_typeof(p_payload->'catalog') is distinct from 'array' or jsonb_array_length(p_payload->'catalog')=0 then raise exception 'Pengaturan tidak valid'; end if;
   s.settings:=p_payload;
 when 'sequence' then s.sequence:=(p_payload->>'sequence')::bigint;
 when 'issue' then
   r:=p_payload->'record';
   if coalesce(r->>'id','')='' or coalesce(r->>'invoice','')='' or coalesce(r->>'contact','')='' or jsonb_typeof(r->'rows') is distinct from 'array' or jsonb_array_length(r->'rows')=0 then raise exception 'Surat tidak lengkap'; end if;
   finished:=(r->>'finished')::date;
   if finished is null then raise exception 'Tanggal tidak valid'; end if;
   if coalesce((p_payload->>'auto')::boolean,false) then
     n:=s.sequence;
     loop
       number_text:=lpad(n::text,greatest(4,length(n::text)),'0')||'/STPM-GAR/'||months[extract(month from finished)::int]||'/'||extract(year from finished)::int;
       exit when not exists(select 1 from jsonb_array_elements(s.records) x where regexp_replace(upper(x->>'number'),'[^A-Z0-9]','','g')=regexp_replace(upper(number_text),'[^A-Z0-9]','','g'));
       n:=n+1;
     end loop;
     r:=jsonb_set(r,'{number}',to_jsonb(number_text)); s.sequence:=n+1;
   end if;
   if coalesce(regexp_replace(upper(r->>'number'),'[^A-Z0-9]','','g'),'')='' or exists(select 1 from jsonb_array_elements(s.records) x where x->>'id'=r->>'id' or regexp_replace(upper(x->>'number'),'[^A-Z0-9]','','g')=regexp_replace(upper(r->>'number'),'[^A-Z0-9]','','g')) then raise exception 'Nomor surat atau ID sudah digunakan'; end if;
   s.records:=jsonb_build_array(r)||s.records;
 when 'restore' then
   incoming:=p_payload->'records';
   if jsonb_typeof(incoming) is distinct from 'array' then raise exception 'Backup tidak valid'; end if;
   for r in select * from jsonb_array_elements(incoming) loop
     if coalesce(r->>'id','')='' or coalesce(regexp_replace(upper(r->>'number'),'[^A-Z0-9]','','g'),'')='' then raise exception 'Surat backup tidak valid'; end if;
     if not exists(select 1 from jsonb_array_elements(s.records) x where x->>'id'=r->>'id' or regexp_replace(upper(x->>'number'),'[^A-Z0-9]','','g')=regexp_replace(upper(r->>'number'),'[^A-Z0-9]','','g')) then s.records:=s.records||jsonb_build_array(r); end if;
   end loop;
   s.sequence:=greatest(s.sequence,coalesce((p_payload->>'sequence')::bigint,1));
   if p_payload->'settings' is not null and jsonb_typeof(p_payload->'settings')='object' then s.settings:=p_payload->'settings'; end if;
 else raise exception 'Operasi tidak dikenal';
 end case;
 update public.warranty_state set revision=s.revision+1,sequence=s.sequence,settings=s.settings,records=s.records,updated_at=now() where id=1 returning * into s;
 return to_jsonb(s);
end; $$;
revoke all on function public.warranty_commit(bigint,text,jsonb) from public, anon, authenticated;
grant execute on function public.warranty_commit(bigint,text,jsonb) to authenticated;
commit;
-- AFTER creating each staff account in Authentication > Users, run separately:
-- insert into public.warranty_staff(user_id) select id from auth.users where email='staff@example.com' on conflict do nothing;
