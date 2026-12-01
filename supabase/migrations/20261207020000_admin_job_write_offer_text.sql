-- Admin: nuevo trabajo write_offer_text («Reescribir con DeepSeek» en un borrador).
alter table admin_jobs drop constraint admin_jobs_type_check;
alter table admin_jobs add constraint admin_jobs_type_check check (type in (
    'create_offer_from_url', 'publish_draft', 'sync_post', 'invite_user', 'revoke_user', 'revalidate',
    'write_offer_text'));
