-- HOSTELOS — 0007_correction_keys.sql
-- Correction patches are persisted in snake_case (reason_text,
-- expected_return_at) by private.normalize_correction_patch and exposed as
-- camelCase to the UI by the API snapshot layer. Backfill any legacy/seed rows
-- that were stored with camelCase keys so review_correction can normalise them.

update public.correction_requests
   set proposed_changes =
         (proposed_changes - 'reasonText' - 'expectedReturnAt')
         || case when proposed_changes ? 'reasonText'
                 then jsonb_build_object('reason_text', proposed_changes -> 'reasonText')
                 else '{}'::jsonb end
         || case when proposed_changes ? 'expectedReturnAt'
                 then jsonb_build_object('expected_return_at', proposed_changes -> 'expectedReturnAt')
                 else '{}'::jsonb end
 where proposed_changes ? 'reasonText' or proposed_changes ? 'expectedReturnAt';

do $$
begin
  if exists (
    select 1 from public.exit_requests
     where corrected_fields ? 'reasonText' or corrected_fields ? 'expectedReturnAt'
  ) then
    perform set_config('hostelos.lifecycle_write', 'on', true);
    update public.exit_requests
       set corrected_fields =
             (corrected_fields - 'reasonText' - 'expectedReturnAt')
             || case when corrected_fields ? 'reasonText'
                     then jsonb_build_object('reason_text', corrected_fields -> 'reasonText')
                     else '{}'::jsonb end
             || case when corrected_fields ? 'expectedReturnAt'
                     then jsonb_build_object('expected_return_at', corrected_fields -> 'expectedReturnAt')
                     else '{}'::jsonb end
     where corrected_fields ? 'reasonText' or corrected_fields ? 'expectedReturnAt';
    perform set_config('hostelos.lifecycle_write', 'off', true);
  end if;
end $$;
