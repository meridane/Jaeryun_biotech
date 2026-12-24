-- Keep collection records recoverable while hiding deleted rows from normal views.
alter table public.collections
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id) on delete set null;

-- Existing collections UPDATE policy already restricts updates to COLLECTA admins.
-- The existing collections_audit_update trigger records the before/after row values.
