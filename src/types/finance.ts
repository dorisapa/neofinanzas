export type Currency = 'VES' | 'USD' | 'EUR' | 'USDT';
export type AccountType = 'cash' | 'bank' | 'wallet' | 'other';
export type TxType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'savings_deposit'
  | 'savings_withdrawal';

export interface ExchangeRate {
  id: string;
  rate_date: string;
  currency_code: string;
  source: string;
  rate: number;
}

export interface Account {
  id: string;
  name: string;
  currency: Currency;
  account_type: AccountType;
  initial_balance: number;
  is_active: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  currency: Currency;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
}

export interface Transaction {
  id: string;
  tx_date: string;
  type: TxType;
  account_id: string;
  amount: number;
  currency: Currency;
  exchange_rate: number;
  rate_source: string;
  amount_usd: number;
  destination_account_id: string | null;
  destination_amount: number | null;
  category_id: string | null;
  savings_goal_id: string | null;
  notes: string | null;
  created_at: string;
}

export type DebtFrequency =
  | 'biweekly'
  | 'every_15_days'
  | 'monthly'
  | 'flexible';
export type DebtDirection = 'owed' | 'lent';

export interface Debt {
  id: string;
  direction?: DebtDirection;
  payment_method?: string | null;
  title: string;
  provider: string;
  currency: Currency;
  total_purchase: number;
  initial_payment: number;
  total_debt: number;
  installments_count: number;
  frequency: DebtFrequency;
  start_date: string;
  status: 'active' | 'paid';
  notes: string | null;
  created_at: string;
}

export interface DebtInstallment {
  id: string;
  debt_id: string;
  installment_number: number;
  due_date: string;
  amount: number;
  status: 'pending' | 'paid';
  paid_at: string | null;
  transaction_id: string | null;
}

export interface SavingsGoalMember {
  id: string;
  goal_id: string;
  user_id: string;
  user_email: string;
  role: 'owner' | 'member';
}

export interface SavingsGoalContribution {
  id: string;
  goal_id: string;
  user_id: string;
  user_email: string;
  amount: number;
  type: 'deposit' | 'withdrawal';
  tx_date: string;
  transaction_id: string | null;
  notes: string | null;
  created_at: string;
}