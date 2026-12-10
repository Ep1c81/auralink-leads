begin;
create table public.whatsapp_authorized_inbound (
 message_id text primary key references public.whatsapp_inbound_receipts(message_id),
 phone text not null,
 body text not null,
 provider_timestamp text,
 received_at timestamptz not null default now()
);
alter table public.whatsapp_authorized_inbound enable row level security;
revoke all on public.whatsapp_authorized_inbound from public, anon, authenticated;
grant select on public.whatsapp_authorized_inbound to service_role;
create function public.store_authorized_whatsapp_inbound(p_phone text,p_message_id text,p_body text,p_timestamp text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if p_phone is null or p_phone !~ '^[1-9][0-9]{6,14}$' or p_body is null or length(btrim(p_body)) = 0 or length(p_body)>65536 then return false; end if;
 if not public.claim_whatsapp_inbound(p_phone,p_message_id) then return false; end if;
 insert into public.whatsapp_authorized_inbound(message_id,phone,body,provider_timestamp) values(p_message_id,p_phone,p_body,p_timestamp);
 return true;
end;
$$;
revoke all on function public.store_authorized_whatsapp_inbound(text,text,text,text) from public, anon, authenticated;
grant execute on function public.store_authorized_whatsapp_inbound(text,text,text,text) to service_role;
commit;