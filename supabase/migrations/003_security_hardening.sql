-- JogGing — Security & Performance Hardening (resolves Supabase Advisor lints 0028/0029/0001)

-- 1. Revoke direct API execution from anon & authenticated on internal trigger functions
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_user_immutable_columns() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_dropoff_admin_columns() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_event_quota() FROM PUBLIC, anon, authenticated;

-- 2. Revoke direct execution from anon on authenticated-only RPCs & RLS helpers
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_user_status() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_vest_serial(TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.submit_plogging_session(UUID, TEXT, NUMERIC, INTEGER, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, INTEGER) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.approve_monthly_top_10(TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.disqualify_plogging_session(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_my_leaderboard_rank() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_public_profiles(UUID[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_my_rewards() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_partner_rewards() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_my_reward_shipping(UUID, TEXT) FROM PUBLIC, anon;

-- Keep authenticated execution explicit where required by app RPCs and RLS policies
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_vest_serial(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_plogging_session(UUID, TEXT, NUMERIC, INTEGER, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_monthly_top_10(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.disqualify_plogging_session(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_leaderboard_rank() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_profiles(UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_rewards() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_partner_rewards() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_my_reward_shipping(UUID, TEXT) TO authenticated;

-- 3. Add covering indexes for remaining foreign keys (Performance Advisor 0001)
CREATE INDEX IF NOT EXISTS idx_event_messages_user ON public.event_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_events_dropoff ON public.events(drop_off_id) WHERE drop_off_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_events_sponsor ON public.events(sponsor_id) WHERE sponsor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audits_reward ON public.monthly_winner_audits(reward_id) WHERE reward_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rewards_partner ON public.rewards(partner_id) WHERE partner_id IS NOT NULL;
