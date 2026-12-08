-- Venta directa con cliente opcional, importes libres y descuentos.
-- Los importes se validan y recalculan en PostgreSQL; el navegador no decide los totales finales.

alter table public.sales
  add column if not exists customer_name_snapshot text,
  add column if not exists customer_phone_snapshot text;

create or replace function public.checkout_pos_sale_v2(
  p_request_id uuid,
  p_appointment_id uuid,
  p_items jsonb,
  p_customer_name text,
  p_customer_phone text,
  p_payment_method text
)
returns table (
  out_sale_id uuid,
  out_payment_id uuid,
  out_total_cents integer,
  out_subtotal_cents integer,
  out_tax_cents integer,
  out_tax_rate_bps integer,
  out_payment_method text,
  out_paid_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_sale_id uuid;
  v_payment_id uuid;
  v_paid_at timestamptz := clock_timestamp();
  v_customer_id uuid;
  v_customer_name text := nullif(left(trim(coalesce(p_customer_name, '')), 120), '');
  v_customer_phone text := nullif(left(trim(coalesce(p_customer_phone, '')), 30), '');
  v_appointment public.appointments%rowtype;
  v_service public.services%rowtype;
  v_item jsonb;
  v_normalized jsonb := '[]'::jsonb;
  v_kind text;
  v_description text;
  v_service_id uuid;
  v_quantity integer;
  v_unit_price integer;
  v_line_total integer;
  v_line_subtotal integer;
  v_line_tax integer;
  v_total integer := 0;
  v_subtotal integer := 0;
  v_tax integer := 0;
  v_tax_rate_bps integer := 2100;
  v_discount_count integer := 0;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p where p.id = v_actor and p.role = 'admin'
  ) then
    raise exception 'FORBIDDEN';
  end if;

  if p_payment_method not in ('cash', 'card', 'bizum') then
    raise exception 'INVALID_PAYMENT_METHOD';
  end if;

  select s.id, pay.id, s.total_cents, s.subtotal_cents, s.tax_cents, s.tax_rate_bps,
         pay.method::text, pay.paid_at
    into out_sale_id, out_payment_id, out_total_cents, out_subtotal_cents,
         out_tax_cents, out_tax_rate_bps, out_payment_method, out_paid_at
    from public.sales s
    join public.payments pay on pay.sale_id = s.id
   where s.pos_request_id = p_request_id
   order by pay.created_at
   limit 1;
  if out_sale_id is not null then return next; return; end if;

  if p_appointment_id is not null then
    select * into v_appointment
      from public.appointments a
     where a.id = p_appointment_id
     for update;
    if not found or v_appointment.is_paid then raise exception 'APPOINTMENT_NOT_CHARGEABLE'; end if;

    v_customer_id := v_appointment.customer_id;
    select c.full_name, c.phone into v_customer_name, v_customer_phone
      from public.customers c where c.id = v_customer_id;
    v_normalized := v_normalized || jsonb_build_array(jsonb_build_object(
      'serviceId', v_appointment.service_id,
      'description', v_appointment.service_name,
      'quantity', 1,
      'unitPriceCents', v_appointment.price_cents,
      'kind', 'appointment'
    ));
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'INVALID_ITEMS'; end if;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_kind := coalesce(v_item->>'kind', 'service');
    v_quantity := greatest(1, least(20, coalesce((v_item->>'quantity')::integer, 1)));
    v_service_id := nullif(v_item->>'serviceId', '')::uuid;

    if v_kind = 'service' then
      select * into v_service from public.services s
       where s.id = v_service_id and s.is_active and s.deleted_at is null;
      if not found then raise exception 'SERVICE_UNAVAILABLE'; end if;
      v_description := v_service.name;
      v_unit_price := v_service.price_cents;
    elsif v_kind = 'manual' then
      v_description := nullif(left(trim(coalesce(v_item->>'description', '')), 120), '');
      v_unit_price := coalesce((v_item->>'unitPriceCents')::integer, 0);
      if v_description is null or v_unit_price < 1 or v_unit_price > 1000000 then
        raise exception 'INVALID_MANUAL_ITEM';
      end if;
      v_service_id := null;
    elsif v_kind = 'discount' then
      v_discount_count := v_discount_count + 1;
      if v_discount_count > 1 then raise exception 'MULTIPLE_DISCOUNTS'; end if;
      v_description := nullif(left(trim(coalesce(v_item->>'description', '')), 120), '');
      v_unit_price := -abs(coalesce((v_item->>'unitPriceCents')::integer, 0));
      v_quantity := 1;
      if v_description is null or v_unit_price = 0 then raise exception 'INVALID_DISCOUNT'; end if;
      v_service_id := null;
    else
      raise exception 'INVALID_ITEM_KIND';
    end if;

    v_normalized := v_normalized || jsonb_build_array(jsonb_build_object(
      'serviceId', v_service_id,
      'description', v_description,
      'quantity', v_quantity,
      'unitPriceCents', v_unit_price,
      'kind', v_kind
    ));
  end loop;

  if jsonb_array_length(v_normalized) = 0 then raise exception 'EMPTY_SALE'; end if;
  for v_item in select value from jsonb_array_elements(v_normalized)
  loop
    v_line_total := (v_item->>'quantity')::integer * (v_item->>'unitPriceCents')::integer;
    v_line_subtotal := round(v_line_total * 10000.0 / (10000 + v_tax_rate_bps));
    v_total := v_total + v_line_total;
    v_subtotal := v_subtotal + v_line_subtotal;
    v_tax := v_tax + (v_line_total - v_line_subtotal);
  end loop;
  if v_total <= 0 then raise exception 'INVALID_SALE_TOTAL'; end if;

  insert into public.sales (
    appointment_id, customer_id, customer_name_snapshot, customer_phone_snapshot,
    subtotal_cents, tax_cents, total_cents, tax_rate_bps, paid_at, created_by, pos_request_id
  ) values (
    p_appointment_id, v_customer_id, v_customer_name, v_customer_phone,
    v_subtotal, v_tax, v_total, v_tax_rate_bps, v_paid_at, v_actor, p_request_id
  ) returning id into v_sale_id;

  for v_item in select value from jsonb_array_elements(v_normalized)
  loop
    v_line_total := (v_item->>'quantity')::integer * (v_item->>'unitPriceCents')::integer;
    v_line_subtotal := round(v_line_total * 10000.0 / (10000 + v_tax_rate_bps));
    v_line_tax := v_line_total - v_line_subtotal;
    insert into public.sale_items (
      sale_id, service_id, description, quantity, unit_price_cents,
      subtotal_cents, tax_cents, total_cents, tax_rate_bps
    ) values (
      v_sale_id, nullif(v_item->>'serviceId', '')::uuid, v_item->>'description',
      (v_item->>'quantity')::integer, (v_item->>'unitPriceCents')::integer,
      v_line_subtotal, v_line_tax, v_line_total, v_tax_rate_bps
    );
  end loop;

  insert into public.payments (sale_id, method, amount_cents, paid_at, created_by)
  values (v_sale_id, p_payment_method::public.pos_payment_method, v_total, v_paid_at, v_actor)
  returning id into v_payment_id;

  if p_appointment_id is not null then
    update public.appointments set is_paid = true, status = 'completed', updated_at = v_paid_at
     where id = p_appointment_id;
  end if;

  return query select v_sale_id, v_payment_id, v_total, v_subtotal, v_tax,
    v_tax_rate_bps, p_payment_method, v_paid_at;
end;
$$;

revoke all on function public.checkout_pos_sale_v2(uuid, uuid, jsonb, text, text, text) from public;
grant execute on function public.checkout_pos_sale_v2(uuid, uuid, jsonb, text, text, text) to authenticated;

notify pgrst, 'reload schema';
