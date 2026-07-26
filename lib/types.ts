// Shared row types. These mirror supabase/schema.sql exactly.

export type Deployment = {
  deployment_id: string;
  pair_label: string | null;
  vps_host: string | null;
  vps_port: number | null;
  ea_version: string | null;
  a_broker: string | null;
  a_login: number | null;
  a_symbol: string | null;
  a_last_seen: string | null;
  b_broker: string | null;
  b_login: number | null;
  b_symbol: string | null;
  b_last_seen: string | null;
  notes: string | null;
  first_seen: string;
  updated_at: string;
};

export type Cycle = {
  id: number;
  cycle_uid: string;
  deployment_id: string;
  ea_version: string;
  symbol: string;
  direction: string;
  t_signal: number | null;
  t_leg1_fill: number | null;
  t_hedge_fill: number | null;
  t_close: number | null;
  opened_at: string;
  cycle_duration_ms: number | null;
  ab_lag_ms: number | null;
  signal_to_fill_ms: number | null;
  a_delta_pts: number | null;
  a_brokers_agreed: number | null;
  a_price_at_signal: number | null;
  b_price_at_signal: number | null;
  b_spread_pts_at_signal: number | null;
  hedge_opened: boolean;
  hedge_trigger_pts_used: number | null;
  leg1_ticket: number | null;
  leg1_expected_price: number | null;
  leg1_actual_price: number | null;
  leg1_slippage_pts: number | null;
  hedge_ticket: number | null;
  hedge_expected_price: number | null;
  hedge_actual_price: number | null;
  hedge_slippage_pts: number | null;
  locked_profit_pts: number | null;
  exit_reason: string | null;
  final_state: string | null;
  gross_pts: number | null;
  net_pts: number | null;
  net_money: number | null;
  is_win: boolean | null;
  session: string | null;
  b_atr_m1_pts: number | null;
  created_at: string;
};

export type EaEvent = {
  id: number;
  ts: string;
  deployment_id: string | null;
  ea_version: string;
  role: string;
  broker: string;
  symbol: string;
  event_type: string;
  payload: Record<string, unknown>;
};

// Health of a heartbeat side, derived from its last_seen timestamp.
export type Health = 'green' | 'yellow' | 'red' | 'none';
