export type PlayerRole = 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type RegistrationStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Finalized';

export type PaymentStatus =
  | 'Payment Pending'
  | 'Under Verification'
  | 'Payment Approved'
  | 'Payment Rejected';

export type PaymentMethod = '' | 'JazzCash' | 'Easypaisa';

export type RemainingDueType = 'before_tournament' | 'after_matches' | 'specific_date';

export interface Player {
  id?: number;
  team_id?: number;
  sort_order: number;
  is_captain: boolean;
  is_vice_captain: boolean;
  full_name: string;
  role: PlayerRole;
  photo_url: string;
}

export interface Team {
  id: number;
  team_code: string;
  team_name: string;
  logo_url: string;
  captain_name: string;
  captain_mobile: string;
  captain_photo_url: string;
  vice_captain_name: string;
  registration_status: RegistrationStatus;
  admin_note: string;
  roster_locked: boolean;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_receipt_url: string;
  payment_tx_ref: string;
  payment_note: string;
  advance_paid_amount: number;
  remaining_paid: boolean;
  submitted_at: string;
  approved_at: string;
  finalized_at: string;
  created_at: string;
  updated_at: string;
  players: Player[];
  restricted_matches?: string[];
}

export interface RestrictedPlayer {
  id: number;
  full_name: string;
  reason: string;
  created_at: string;
  updated_at: string;
}

export interface TournamentSettings {
  total_fee: number;
  advance_fee: number;
  remaining_fee: number;
  account_title: string;
  bank_wallet: string;
  account_number: string;
  jazzcash_number: string;
  easypaisa_number: string;
  remaining_due_type: RemainingDueType;
  remaining_due_value: string;
}

export interface AdminAccount {
  id: number;
  admin_code: string;
  full_name: string;
  role: 'Super Admin' | 'Admin';
  created_at: string;
}

export interface AuditLog {
  id: number;
  team_id: number | null;
  team_code: string;
  admin_id: number;
  admin_code: string;
  action: string;
  details: string;
  created_at: string;
}

export interface AuthSession {
  role: 'team' | 'admin';
  token: string;
  team?: Team;
  admin?: AdminAccount;
}
