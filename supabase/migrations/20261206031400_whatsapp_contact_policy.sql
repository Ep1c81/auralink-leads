create table if not exists public.whatsapp_contact_policy (
 phone text primary key check (phone ~ '^[1-9][0-9]{7,14}$'),
 business_verified boolean not null default false,
 personal_excluded boolean not null default true,
 consent_at timestamptz,
 consent_evidence text,
 revoked_at timestamptz,
 check (consent_at is null or nullif(btrim(consent_evidence),'') is not null)
);
create table if not exists public.whatsapp_inbound_receipts (
 message_id text primary key,
 received_at timestamptz not null default now()
);
alter table public.whatsapp_contact_policy enable row level security;
alter table public.whatsapp_inbound_receipts enable row level security;
revoke all on public.whatsapp_contact_policy, public.whatsapp_inbound_receipts from anon, authenticated;
create or replace function public.claim_whatsapp_inbound(p_phone text,p_message_id text) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
 if p_message_id is null or length(p_message_id) not between 1 and 512 then return false; end if;
 perform 1 from public.whatsapp_contact_policy where phone=p_phone and business_verified and not personal_excluded and consent_at <= now() and revoked_at is null for update;
 if not found then return false; end if;
 insert into public.whatsapp_inbound_receipts(message_id) values(p_message_id) on conflict do nothing;
 return found;
end; $$;
revoke all on function public.claim_whatsapp_inbound(text,text) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_inbound(text,text) to service_role;
