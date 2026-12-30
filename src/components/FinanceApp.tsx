'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  LayoutGrid,
  LogOut,
  Moon,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import DebtsSection from '@/components/DebtsSection';
import SavingsSection from '@/components/SavingsSection';
import type {
  Account,
  AccountType,
  Category,
  Currency,
  Debt,
  DebtInstallment,
  SavingsGoal,
  SavingsGoalContribution,
  SavingsGoalMember,
  Transaction,
  TxType,
} from '@/types/finance';

type Tab = 'home' | 'accounts' | 'savings' | 'debts';
type RateMode = 'USD_BCV' | 'EUR_BCV' | 'MANUAL';
type TxFilter = 'all' | 'expense' | 'income' | 'savings' | 'transfer';
type Theme = 'dark' | 'light';

const DEFAULT_CATEGORIES: Array<{ name: string; type: 'income' | 'expense' }> = [
  { name: 'Salario / Honorarios', type: 'income' },
  { name: 'Proyectos / Ventas', type: 'income' },
  { name: 'Otros Ingresos', type: 'income' },
  { name: 'Comida / Mercado', type: 'expense' },
  { name: 'Transporte / Gasolina', type: 'expense' },
  { name: 'Servicios / Internet', type: 'expense' },
  { name: 'Salud / Personal', type: 'expense' },
  { name: 'Salidas / Gustos', type: 'expense' },
  { name: 'Otros Gastos', type: 'expense' },
];

const CURRENCY_SYMBOL: Record<Currency, string> = {
  VES: 'Bs.',
  USD: '$',
  EUR: '€',
  USDT: 'USDT ',
};

const CATEGORY_COLORS = [
  '#10b981',
  '#38bdf8',
  '#f59e0b',
  '#a855f7',
  '#fb7185',
  '#64748b',
];

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function fmt(amount: number, currency: Currency): string {
  const num = Number(amount || 0);
  const sign = num < 0 ? '-' : '';
  const formatted = Math.abs(num).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${CURRENCY_SYMBOL[currency]}${formatted}`;
}

function todayVE(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function accountCardGradient(type: AccountType): string {
  if (type === 'bank') {
    return 'linear-gradient(135deg, #0f1f3d 0%, #173463 62%, #0c172b 100%)';
  }
  if (type === 'cash') {
    return 'linear-gradient(135deg, #0a2a22 0%, #10493a 62%, #071e18 100%)';
  }
  if (type === 'wallet') {
    return 'linear-gradient(135deg, #21153b 0%, #3a2267 62%, #170e2b 100%)';
  }
  return 'linear-gradient(135deg, #1b222c 0%, #2d3748 62%, #131820 100%)';
}

function accountTypeLabel(type: AccountType): string {
  if (type === 'bank') return 'Banco';
  if (type === 'cash') return 'Efectivo';
  if (type === 'wallet') return 'Billetera';
  return 'Otro';
}

export default function FinanceApp() {
  const [tab, setTab] = useState<Tab>('home');
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<Theme>('dark');
  const [hideBalances, setHideBalances] = useState(false);
  const [txFilter, setTxFilter] = useState<TxFilter>('all');

  const [usdBcv, setUsdBcv] = useState<number>(0);
  const [eurBcv, setEurBcv] = useState<number>(0);
  const [rateDate, setRateDate] = useState<string>('');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [savings, setSavings] = useState<SavingsGoal[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [currentUserEmail, setCurrentUserEmail] = useState<string>('');
  const [goalMembers, setGoalMembers] = useState<SavingsGoalMember[]>([]);
  const [goalContributions, setGoalContributions] = useState<
    SavingsGoalContribution[]
  >([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [installments, setInstallments] = useState<DebtInstallment[]>([]);

  // Modales
  const [showTxModal, setShowTxModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  // Formulario de movimiento
  const [txType, setTxType] = useState<TxType>('expense');
  const [txDate, setTxDate] = useState<string>(todayVE());
  const [txAccountId, setTxAccountId] = useState<string>('');
  const [txDestAccountId, setTxDestAccountId] = useState<string>('');
  const [txCategoryId, setTxCategoryId] = useState<string>('');
  const [txGoalId, setTxGoalId] = useState<string>('');
  const [txAmount, setTxAmount] = useState<string>('');
  const [txDestAmount, setTxDestAmount] = useState<string>('');
  const [txForeignRef, setTxForeignRef] = useState<string>('');
  const [rateMode, setRateMode] = useState<RateMode>('USD_BCV');
  const [manualRate, setManualRate] = useState<string>('');
  const [txNotes, setTxNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Formulario nueva cuenta
  const [accName, setAccName] = useState('');
  const [accCurrency, setAccCurrency] = useState<Currency>('USD');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accInitial, setAccInitial] = useState('0');

  const mask = (text: string) => (hideBalances ? '•••••' : text);

  useEffect(() => {
    const savedTheme = localStorage.getItem('finanzas-theme');
    const initialTheme: Theme = savedTheme === 'light' ? 'light' : 'dark';
    setTheme(initialTheme);
    document.documentElement.dataset.theme = initialTheme;

    const savedHide = localStorage.getItem('finanzas-hide-balances');
    if (savedHide === '1') setHideBalances(true);
  }, []);

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem('finanzas-theme', next);
  }

  function toggleHideBalances() {
    const next = !hideBalances;
    setHideBalances(next);
    localStorage.setItem('finanzas-hide-balances', next ? '1' : '0');
  }

  const loadData = useCallback(async () => {
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id);
      setCurrentUserEmail(user.email || '');
    }

    const [
      ratesRes,
      accRes,
      catRes,
      savRes,
      txRes,
      debtsRes,
      instRes,
      membersRes,
      contribsRes,
    ] = await Promise.all([
      supabase
        .from('exchange_rates')
        .select('*')
        .eq('source', 'BCV')
        .order('rate_date', { ascending: false })
        .limit(10),
      supabase
        .from('accounts')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: true }),
      supabase
        .from('categories')
        .select('*')
        .order('name', { ascending: true }),
      supabase
        .from('savings_goals')
        .select('*')
        .eq('is_archived', false)
        .order('created_at', { ascending: true }),
      supabase
        .from('transactions')
        .select('*')
        .order('tx_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(150),
      supabase
        .from('debts')
        .select('*')
        .order('status', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('debt_installments')
        .select('*')
        .order('due_date', { ascending: true }),
      supabase.from('savings_goal_members').select('*'),
      supabase
        .from('savings_goal_contributions')
        .select('*')
        .order('tx_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    if (ratesRes.data) {
      const latestUsd = ratesRes.data.find((r) => r.currency_code === 'USD');
      const latestEur = ratesRes.data.find((r) => r.currency_code === 'EUR');
      if (latestUsd) {
        setUsdBcv(Number(latestUsd.rate));
        setRateDate(latestUsd.rate_date);
      }
      if (latestEur) setEurBcv(Number(latestEur.rate));
    }

    const loadedAccounts = (accRes.data || []) as Account[];
    setAccounts(loadedAccounts);
    if (loadedAccounts.length > 0) {
      setTxAccountId((prev) =>
        loadedAccounts.some((a) => a.id === prev) ? prev : loadedAccounts[0].id
      );
    } else {
      setTxAccountId('');
    }

    let loadedCategories = (catRes.data || []) as Category[];
    if (loadedCategories.length === 0) {
      const { data: seeded } = await supabase
        .from('categories')
        .insert(DEFAULT_CATEGORIES)
        .select('*');
      if (seeded) loadedCategories = seeded as Category[];
    }
    setCategories(loadedCategories);

    setSavings((savRes.data || []) as SavingsGoal[]);
    setTransactions((txRes.data || []) as Transaction[]);
    setDebts((debtsRes.data || []) as Debt[]);
    setInstallments((instRes.data || []) as DebtInstallment[]);
    setGoalMembers((membersRes.data || []) as SavingsGoalMember[]);
    setGoalContributions((contribsRes.data || []) as SavingsGoalContribution[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toUsd = useCallback(
    (amount: number, currency: Currency): number => {
      if (currency === 'USD' || currency === 'USDT') return amount;
      if (currency === 'VES') return usdBcv > 0 ? amount / usdBcv : 0;
      if (currency === 'EUR') {
        return usdBcv > 0 && eurBcv > 0 ? amount * (eurBcv / usdBcv) : amount;
      }
      return amount;
    },
    [usdBcv, eurBcv]
  );

  const accountBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const acc of accounts) {
      map[acc.id] = Number(acc.initial_balance);
    }
    for (const tx of transactions) {
      const amt = Number(tx.amount);
      if (tx.type === 'income' && map[tx.account_id] !== undefined) {
        map[tx.account_id] += amt;
      } else if (tx.type === 'expense' && map[tx.account_id] !== undefined) {
        map[tx.account_id] -= amt;
      } else if (tx.type === 'transfer') {
        if (map[tx.account_id] !== undefined) map[tx.account_id] -= amt;
        if (
          tx.destination_account_id &&
          map[tx.destination_account_id] !== undefined
        ) {
          map[tx.destination_account_id] += Number(tx.destination_amount ?? amt);
        }
      }
    }
    return map;
  }, [accounts, transactions]);

  const totalBalanceUsd = useMemo(() => {
    return accounts.reduce(
      (sum, acc) => sum + toUsd(accountBalances[acc.id] ?? 0, acc.currency),
      0
    );
  }, [accounts, accountBalances, toUsd]);

  const totalSavingsUsd = useMemo(() => {
    return savings.reduce((sum, g) => {
      const myContribs = goalContributions.filter(
        (c) => c.goal_id === g.id && c.user_id === currentUserId
      );
      const myNet = Math.max(
        0,
        myContribs.reduce(
          (s, c) =>
            s + (c.type === 'deposit' ? Number(c.amount) : -Number(c.amount)),
          0
        )
      );
      const myAmount = Math.min(Number(g.current_amount), myNet);
      return sum + toUsd(myAmount, g.currency);
    }, 0);
  }, [savings, goalContributions, currentUserId, toUsd]);

  const availableUsd = totalBalanceUsd - totalSavingsUsd;

  // Resumen mensual (ingresos vs gastos y top categorías)
  const currentMonthKey = todayVE().slice(0, 7);
  const currentMonthLabel =
    MONTHS_ES[Math.max(0, Number(currentMonthKey.slice(5, 7)) - 1)] || '';

  const monthStats = useMemo(() => {
    let incomeUsd = 0;
    let expenseUsd = 0;
    const catTotals: Record<string, number> = {};

    for (const tx of transactions) {
      if (!tx.tx_date.startsWith(currentMonthKey)) continue;
      const usdVal = Number(tx.amount_usd || 0);
      if (tx.type === 'income') {
        incomeUsd += usdVal;
      } else if (tx.type === 'expense') {
        expenseUsd += usdVal;
        const catName =
          categories.find((c) => c.id === tx.category_id)?.name ||
          'Sin categoría';
        catTotals[catName] = (catTotals[catName] || 0) + usdVal;
      }
    }

    const breakdown = Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, amount], idx) => ({
        name,
        amount,
        pct: expenseUsd > 0 ? Math.round((amount / expenseUsd) * 100) : 0,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      }));

    return { incomeUsd, expenseUsd, breakdown };
  }, [transactions, categories, currentMonthKey]);

  const visibleTransactions = useMemo(() => {
    if (txFilter === 'all') return transactions;
    if (txFilter === 'savings') {
      return transactions.filter(
        (tx) =>
          tx.type === 'savings_deposit' || tx.type === 'savings_withdrawal'
      );
    }
    return transactions.filter((tx) => tx.type === txFilter);
  }, [transactions, txFilter]);

  const selectedAccount = accounts.find((a) => a.id === txAccountId);

  const activeRate = useMemo(() => {
    if (rateMode === 'USD_BCV') return usdBcv || 1;
    if (rateMode === 'EUR_BCV') return eurBcv || 1;
    return Number(manualRate) > 0 ? Number(manualRate) : usdBcv || 1;
  }, [rateMode, usdBcv, eurBcv, manualRate]);

  function handleForeignRefChange(val: string) {
    setTxForeignRef(val);
    const num = Number(val);
    if (num > 0 && activeRate > 0) {
      setTxAmount((num * activeRate).toFixed(2));
    } else if (!val) {
      setTxAmount('');
    }
  }

  function handleRateModeChange(nextMode: RateMode) {
    setRateMode(nextMode);
    const nextRate =
      nextMode === 'USD_BCV'
        ? usdBcv
        : nextMode === 'EUR_BCV'
          ? eurBcv
          : Number(manualRate);
    const foreignNum = Number(txForeignRef);
    if (foreignNum > 0 && nextRate > 0) {
      setTxAmount((foreignNum * nextRate).toFixed(2));
    }
  }

  function openNewTxModal() {
    setTxType('expense');
    setTxDate(todayVE());
    setTxAmount('');
    setTxDestAmount('');
    setTxForeignRef('');
    setTxNotes('');
    setRateMode('USD_BCV');
    if (accounts.length > 0 && !txAccountId) setTxAccountId(accounts[0].id);
    if (accounts.length > 1) {
      const other = accounts.find((a) => a.id !== txAccountId) || accounts[1];
      setTxDestAccountId(other.id);
    }
    const firstExpenseCat = categories.find((c) => c.type === 'expense');
    setTxCategoryId(firstExpenseCat?.id || '');
    if (savings.length > 0) setTxGoalId(savings[0].id);
    setShowTxModal(true);
  }

  async function handleSaveTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAccount) return;
    const numericAmount = Number(txAmount);
    if (!numericAmount || numericAmount <= 0) return;

    setSaving(true);
    const currency = selectedAccount.currency;
    const usedRate = currency === 'VES' ? activeRate : 1;
    const rateSource =
      currency === 'VES'
        ? rateMode === 'MANUAL'
          ? 'MANUAL'
          : rateMode
        : currency;

    const amountUsd =
      currency === 'VES'
        ? usdBcv > 0
          ? Number((numericAmount / usdBcv).toFixed(2))
          : 0
        : Number(toUsd(numericAmount, currency).toFixed(2));

    const payload = {
      tx_date: txDate,
      type: txType,
      account_id: selectedAccount.id,
      amount: numericAmount,
      currency,
      exchange_rate: usedRate,
      rate_source: rateSource,
      amount_usd: amountUsd,
      destination_account_id: txType === 'transfer' ? txDestAccountId || null : null,
      destination_amount:
        txType === 'transfer'
          ? Number(txDestAmount || numericAmount)
          : null,
      category_id:
        txType === 'income' || txType === 'expense' ? txCategoryId || null : null,
      savings_goal_id:
        txType === 'savings_deposit' || txType === 'savings_withdrawal'
          ? txGoalId || null
          : null,
      notes: txNotes.trim() || null,
    };

    const { data: createdTx, error } = await supabase
      .from('transactions')
      .insert(payload)
      .select('id')
      .single();

    if (!error && createdTx) {
      if (
        (txType === 'savings_deposit' || txType === 'savings_withdrawal') &&
        txGoalId
      ) {
        const goal = savings.find((g) => g.id === txGoalId);
        if (goal) {
          const deltaInGoalCurrency =
            goal.currency === currency
              ? numericAmount
              : goal.currency === 'USD' || goal.currency === 'USDT'
                ? amountUsd
                : goal.currency === 'VES'
                  ? amountUsd * (usdBcv || 1)
                  : numericAmount;

          await supabase.from('savings_goal_contributions').insert({
            goal_id: goal.id,
            user_email: currentUserEmail || 'Usuario',
            amount: Number(deltaInGoalCurrency.toFixed(2)),
            type: txType === 'savings_deposit' ? 'deposit' : 'withdrawal',
            tx_date: txDate,
            transaction_id: createdTx.id,
            notes: txNotes.trim() || null,
          });
        }
      }

      setShowTxModal(false);
      await loadData();
    }
    setSaving(false);
  }

  async function handleDeleteTx(tx: Transaction) {
    if (!confirm('¿Eliminar este movimiento?')) return;
    await supabase
      .from('savings_goal_contributions')
      .delete()
      .eq('transaction_id', tx.id);

    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', tx.id);

    if (!error) {
      const linkedInst = installments.find((i) => i.transaction_id === tx.id);
      if (linkedInst) {
        await supabase
          .from('debt_installments')
          .update({ status: 'pending', paid_at: null, transaction_id: null })
          .eq('id', linkedInst.id);
        await supabase
          .from('debts')
          .update({ status: 'active' })
          .eq('id', linkedInst.debt_id);
      }
      await loadData();
    }
  }

  function accountHasTransactions(accountId: string): boolean {
    return transactions.some(
      (tx) =>
        tx.account_id === accountId || tx.destination_account_id === accountId
    );
  }

  function openNewAccountModal() {
    setEditingAccount(null);
    setAccName('');
    setAccCurrency('USD');
    setAccType('bank');
    setAccInitial('0');
    setShowAccountModal(true);
  }

  function openEditAccountModal(acc: Account) {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccCurrency(acc.currency);
    setAccType(acc.account_type);
    setAccInitial(String(acc.initial_balance ?? 0));
    setShowAccountModal(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!accName.trim()) return;
    setSaving(true);

    if (editingAccount) {
      const hasTx = accountHasTransactions(editingAccount.id);
      const { error } = await supabase
        .from('accounts')
        .update({
          name: accName.trim(),
          currency: hasTx ? editingAccount.currency : accCurrency,
          account_type: accType,
          initial_balance: Number(accInitial || 0),
        })
        .eq('id', editingAccount.id);

      if (error) {
        alert(`No se pudo actualizar la cuenta: ${error.message}`);
        setSaving(false);
        return;
      }
    } else {
      const { error } = await supabase.from('accounts').insert({
        name: accName.trim(),
        currency: accCurrency,
        account_type: accType,
        initial_balance: Number(accInitial || 0),
      });

      if (error) {
        alert(`No se pudo crear la cuenta: ${error.message}`);
        setSaving(false);
        return;
      }
    }

    setEditingAccount(null);
    setAccName('');
    setAccInitial('0');
    setShowAccountModal(false);
    setSaving(false);
    await loadData();
  }

  async function handleDeleteAccount(acc: Account) {
    const hasTx = accountHasTransactions(acc.id);

    if (hasTx) {
      const ok = confirm(
        `"${acc.name}" ya tiene movimientos registrados. ¿Deseas archivarla para ocultarla sin perder tu historial?`
      );
      if (!ok) return;

      const { error } = await supabase
        .from('accounts')
        .update({ is_active: false })
        .eq('id', acc.id);

      if (error) {
        alert(`No se pudo archivar la cuenta: ${error.message}`);
        return;
      }
    } else {
      const ok = confirm(`¿Eliminar definitivamente la cuenta "${acc.name}"?`);
      if (!ok) return;

      const { error } = await supabase
        .from('accounts')
        .delete()
        .eq('id', acc.id);

      if (error) {
        alert(`No se pudo eliminar la cuenta: ${error.message}`);
        return;
      }
    }

    await loadData();
  }

  const filteredCategories = categories.filter(
    (c) => c.type === (txType === 'income' ? 'income' : 'expense')
  );

  return (
    <div className="min-h-dvh pb-32">
      {/* Header translúcido estilo iOS */}
      <header
        className="sticky top-0 z-20 backdrop-blur-xl border-b border-[var(--border)] px-4 pb-3"
        style={{
          background: 'var(--header-bg)',
          paddingTop: 'calc(env(safe-area-inset-top) + 12px)',
        }}
      >
        <div className="max-w-md mx-auto space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
  <Image
    src="/logo.png"
    alt="NeoFinanzas"
    width={32}
    height={32}
    className="w-8 h-8 rounded-xl object-cover border border-white/10 shadow-md shadow-emerald-500/20"
    priority
  />
  <h1 className="text-base font-bold tracking-tight">NeoFinanzas</h1>
</div>

            <div className="flex items-center gap-1">
              <button
                onClick={toggleHideBalances}
                className="p-2 rounded-xl text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] transition"
                aria-label={hideBalances ? 'Mostrar saldos' : 'Ocultar saldos'}
              >
                {hideBalances ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={toggleTheme}
                className="p-2 rounded-xl text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] transition"
                aria-label="Cambiar tema"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={loadData}
                className="p-2 rounded-xl text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] transition"
                aria-label="Actualizar"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                />
              </button>
              <button
                onClick={() => supabase.auth.signOut()}
                className="p-2 rounded-xl text-[var(--muted)] hover:text-rose-400 hover:bg-[var(--surface-2)] transition"
                aria-label="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tira compacta de tasas BCV */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-[11px] tabular-nums">
            <span
              className="px-2.5 py-1 rounded-full font-semibold shrink-0"
              style={{
                background: 'var(--accent-soft)',
                color: 'var(--accent-text)',
              }}
            >
              USD BCV {usdBcv ? usdBcv.toFixed(2) : '—'}
            </span>
            <span
              className="px-2.5 py-1 rounded-full font-semibold shrink-0"
              style={{
                background: 'var(--sky-soft)',
                color: 'var(--sky-text)',
              }}
            >
              EUR BCV {eurBcv ? eurBcv.toFixed(2) : '—'}
            </span>
            {rateDate && (
              <span className="text-[var(--subtle)] shrink-0 ml-auto">
                {rateDate}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 pt-4 space-y-5">
        {/* Tarjeta principal estilo Apple Wallet */}
        <section className="hero-wallet rounded-[30px] p-5 text-white relative overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-white/65">
                Disponible real para gastar
              </p>
              <p className="text-[34px] leading-tight font-bold tracking-tight tabular-nums mt-1">
                {mask(fmt(availableUsd, 'USD'))}
              </p>
              {usdBcv > 0 && (
                <p className="text-xs text-white/55 tabular-nums mt-0.5">
                  ≈ {mask(fmt(availableUsd * usdBcv, 'VES'))} a tasa USD BCV
                </p>
              )}
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[10px] font-semibold tracking-wider uppercase text-emerald-300">
              Wallet
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-white/10">
            <div>
              <p className="text-[11px] text-white/55">En cuentas</p>
              <p className="text-base font-semibold tabular-nums mt-0.5">
                {mask(fmt(totalBalanceUsd, 'USD'))}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-white/55">En ahorros</p>
              <p className="text-base font-semibold text-emerald-300 tabular-nums mt-0.5">
                {mask(fmt(totalSavingsUsd, 'USD'))}
              </p>
            </div>
          </div>

          {/* Flujo rápido del mes actual */}
          <div className="grid grid-cols-2 gap-2.5 mt-4">
            <div className="rounded-2xl bg-white/[0.06] border border-white/[0.07] px-3 py-2 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-emerald-400/20 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-white/55">
                  Ingresos {currentMonthLabel}
                </p>
                <p className="text-xs font-semibold text-emerald-300 tabular-nums truncate">
                  {mask(fmt(monthStats.incomeUsd, 'USD'))}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-white/[0.07] px-3 py-2 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-rose-400/20 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-300" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-white/55">
                  Gastos {currentMonthLabel}
                </p>
                <p className="text-xs font-semibold text-rose-200 tabular-nums truncate">
                  {mask(fmt(monthStats.expenseUsd, 'USD'))}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* PESTAÑA INICIO */}
        {tab === 'home' && (
          <section className="space-y-4">
            {accounts.length === 0 && !loading && (
              <div className="fintech-card rounded-3xl p-5 text-center border-dashed">
                <p className="text-sm font-semibold">Crea tu primera cuenta</p>
                <p className="text-xs text-[var(--muted)] mt-1">
                  Ej: Banesco Bs, Efectivo USD o Binance para empezar a registrar movimientos.
                </p>
                <button
                  onClick={openNewAccountModal}
                  className="mt-3.5 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 text-xs font-semibold shadow-md shadow-emerald-500/20"
                >
                  + Agregar cuenta
                </button>
              </div>
            )}

            {/* Resumen visual de gastos por categoría */}
            {monthStats.breakdown.length > 0 && (
              <div className="fintech-card rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold">
                    Gastos de {currentMonthLabel}
                  </p>
                  <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
                    {mask(fmt(monthStats.expenseUsd, 'USD'))}
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full overflow-hidden flex gap-0.5 bg-[var(--surface-2)]">
                  {monthStats.breakdown.map((item) => (
                    <div
                      key={item.name}
                      style={{
                        width: `${Math.max(4, item.pct)}%`,
                        backgroundColor: item.color,
                      }}
                      className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                    />
                  ))}
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                  {monthStats.breakdown.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center gap-1.5 text-[11px]"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-[var(--muted)]">{item.name}</span>
                      <span className="font-semibold tabular-nums">
                        {item.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filtros rápidos + título */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-tight">Movimientos</h2>
                <span className="text-[11px] text-[var(--subtle)] tabular-nums">
                  {visibleTransactions.length} registros
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    ['all', 'Todos'],
                    ['expense', 'Gastos'],
                    ['income', 'Ingresos'],
                    ['savings', 'Ahorros'],
                    ['transfer', 'Cambios'],
                  ] as Array<[TxFilter, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTxFilter(val)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium shrink-0 border transition ${
                      txFilter === val
                        ? 'bg-emerald-500 text-zinc-950 border-emerald-400 font-semibold'
                        : 'border-[var(--border)] text-[var(--muted)] bg-[var(--surface)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {visibleTransactions.length === 0 ? (
              <div className="fintech-card rounded-3xl p-8 text-center">
                <p className="text-xs text-[var(--muted)]">
                  No hay movimientos en esta vista todavía.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {visibleTransactions.map((tx) => {
                  const acc = accounts.find((a) => a.id === tx.account_id);
                  const destAcc = tx.destination_account_id
                    ? accounts.find((a) => a.id === tx.destination_account_id)
                    : null;
                  const cat = categories.find((c) => c.id === tx.category_id);
                  const goal = savings.find((g) => g.id === tx.savings_goal_id);

                  const isIncome = tx.type === 'income';
                  const isExpense = tx.type === 'expense';
                  const title =
                    cat?.name ||
                    goal?.name ||
                    (tx.type === 'transfer'
                      ? 'Transferencia / Cambio'
                      : 'Movimiento');

                  return (
                    <div
                      key={tx.id}
                      className="fintech-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                          style={{
                            background: isIncome
                              ? 'var(--accent-soft)'
                              : isExpense
                                ? 'var(--rose-soft)'
                                : 'var(--sky-soft)',
                            color: isIncome
                              ? 'var(--accent-text)'
                              : isExpense
                                ? 'var(--rose-text)'
                                : 'var(--sky-text)',
                          }}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : isExpense ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowLeftRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{title}</p>
                          <p className="text-[11px] text-[var(--muted)] truncate">
                            {acc?.name || 'Cuenta'}
                            {tx.type === 'transfer' && destAcc
                              ? ` → ${destAcc.name}`
                              : ''}{' '}
                            • {tx.tx_date}
                            {tx.notes ? ` • ${tx.notes}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="text-right">
                          <p
                            className="text-sm font-bold tabular-nums"
                            style={{
                              color: isIncome
                                ? 'var(--accent-text)'
                                : isExpense
                                  ? 'var(--fg)'
                                  : 'var(--sky-text)',
                            }}
                          >
                            {hideBalances
                              ? '••••'
                              : `${isIncome ? '+' : isExpense ? '-' : ''}${fmt(
                                  tx.amount,
                                  tx.currency
                                )}`}
                          </p>
                          {tx.type === 'transfer' &&
destAcc &&
tx.destination_amount !== null ? (
  <p
    className="text-[10px] font-semibold tabular-nums"
    style={{ color: 'var(--accent-text)' }}
  >
    → +{mask(fmt(tx.destination_amount, destAcc.currency))}
  </p>
) : (
  tx.currency !== 'USD' && (
    <p className="text-[10px] text-[var(--subtle)] tabular-nums">
      ≈ {mask(fmt(tx.amount_usd, 'USD'))}
    </p>
  )
)}
                        </div>
                        <button
                          onClick={() => handleDeleteTx(tx)}
                          className="p-1.5 rounded-lg text-[var(--subtle)] hover:text-rose-400 transition"
                          aria-label="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* PESTAÑA CUENTAS (estilo tarjetero) */}
        {tab === 'accounts' && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-tight">Mis Cuentas</h2>
              <button
                onClick={openNewAccountModal}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold transition"
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                }}
              >
                + Nueva cuenta
              </button>
            </div>

            {accounts.length === 0 ? (
              <div className="fintech-card rounded-3xl p-8 text-center">
                <p className="text-xs text-[var(--muted)]">
                  Agrega tus bancos, efectivo o billeteras digitales.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {accounts.map((acc) => {
                  const bal = accountBalances[acc.id] ?? 0;
                  return (
                    <div
                      key={acc.id}
                      style={{ background: accountCardGradient(acc.account_type) }}
                      className="rounded-3xl p-5 text-white border border-white/10 shadow-xl flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
                          {acc.account_type === 'bank' ? (
                            <Landmark className="w-5 h-5 text-sky-300" />
                          ) : acc.account_type === 'cash' ? (
                            <Banknote className="w-5 h-5 text-emerald-300" />
                          ) : acc.account_type === 'wallet' ? (
                            <Wallet className="w-5 h-5 text-violet-300" />
                          ) : (
                            <CreditCard className="w-5 h-5 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">{acc.name}</p>
                          <p className="text-[11px] text-white/60 uppercase tracking-wide mt-0.5">
                            {acc.currency} • {accountTypeLabel(acc.account_type)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <p className="text-lg font-bold tabular-nums">
                            {mask(fmt(bal, acc.currency))}
                          </p>
                          {acc.currency !== 'USD' && (
                            <p className="text-[11px] text-white/60 tabular-nums">
                              ≈ {mask(fmt(toUsd(bal, acc.currency), 'USD'))}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col gap-1 pl-1 border-l border-white/10">
                          <button
                            type="button"
                            onClick={() => openEditAccountModal(acc)}
                            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
                            aria-label="Editar cuenta"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAccount(acc)}
                            className="p-1.5 rounded-lg text-white/70 hover:text-rose-300 hover:bg-white/10 transition"
                            aria-label="Eliminar cuenta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* PESTAÑA FONDOS DE AHORRO */}
        {tab === 'savings' && (
          <SavingsSection
            savings={savings}
            members={goalMembers}
            contributions={goalContributions}
            accounts={accounts}
            categories={categories}
            usdBcv={usdBcv}
            eurBcv={eurBcv}
            currentUserId={currentUserId}
            currentUserEmail={currentUserEmail}
            todayVE={todayVE()}
            hideBalances={hideBalances}
            fmt={fmt}
            toUsd={toUsd}
            onRefresh={loadData}
          />
        )}

        {/* PESTAÑA DEUDAS */}
        {tab === 'debts' && (
          <DebtsSection
            debts={debts}
            installments={installments}
            accounts={accounts}
            categories={categories}
            usdBcv={usdBcv}
            eurBcv={eurBcv}
            todayVE={todayVE()}
            hideBalances={hideBalances}
            fmt={fmt}
            toUsd={toUsd}
            onRefresh={loadData}
          />
        )}
      </main>

      {/* Botón flotante para registrar movimiento */}
      {accounts.length > 0 && (
        <button
          onClick={openNewTxModal}
          className="fixed bottom-[94px] right-5 z-30 w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-400 hover:brightness-105 active:scale-95 text-zinc-950 shadow-xl shadow-emerald-500/30 flex items-center justify-center transition"
          aria-label="Nuevo movimiento"
        >
          <Plus className="w-7 h-7 stroke-[2.5]" />
        </button>
      )}

      {/* Barra de navegación inferior flotante estilo iOS */}
      <div className="fixed bottom-0 inset-x-0 z-20 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pointer-events-none">
        <nav
          className="max-w-md mx-auto grid grid-cols-4 gap-1 p-1.5 rounded-[28px] border border-[var(--border)] backdrop-blur-2xl shadow-2xl pointer-events-auto"
          style={{ background: 'var(--dock-bg)' }}
        >
          {(
            [
              ['home', 'Inicio', LayoutGrid],
              ['accounts', 'Cuentas', Wallet],
              ['savings', 'Ahorros', PiggyBank],
              ['debts', 'Deudas', CreditCard],
            ] as Array<[Tab, string, typeof LayoutGrid]>
          ).map(([value, label, Icon]) => {
            const active = tab === value;
            return (
              <button
                key={value}
                onClick={() => setTab(value)}
                className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-[22px] text-[11px] font-medium transition"
                style={
                  active
                    ? {
                        background: 'var(--accent-soft)',
                        color: 'var(--accent-text)',
                        fontWeight: 600,
                      }
                    : { color: 'var(--muted)' }
                }
              >
                <Icon className="w-5 h-5" />
                {label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* MODAL: NUEVO MOVIMIENTO */}
      {showTxModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-[var(--surface-solid)] border-t sm:border border-[var(--border)] rounded-t-[32px] sm:rounded-[32px] p-5 pb-7 max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Nuevo movimiento</h3>
              <button
                onClick={() => setShowTxModal(false)}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} className="space-y-4">
              {/* Tipo de movimiento */}
              <div
                className="grid grid-cols-4 gap-1 p-1 rounded-2xl border border-[var(--border)]"
                style={{ background: 'var(--surface-input)' }}
              >
                {(
                  [
                    ['expense', 'Gasto'],
                    ['income', 'Ingreso'],
                    ['savings_deposit', 'Ahorro'],
                    ['transfer', 'Cambio'],
                  ] as Array<[TxType, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setTxType(value);
                      const firstCat = categories.find(
                        (c) =>
                          c.type === (value === 'income' ? 'income' : 'expense')
                      );
                      setTxCategoryId(firstCat?.id || '');
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold transition ${
                      txType === value
                        ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 shadow-sm'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    {txType === 'transfer' ? 'Cuenta origen' : 'Cuenta'}
                  </label>
                  <select
                    value={txAccountId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTxAccountId(nextId);
                      if (nextId === txDestAccountId) {
                        const other = accounts.find((a) => a.id !== nextId);
                        setTxDestAccountId(other?.id || '');
                      }
                    }}
                    className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              {/* Calculadora rápida si la cuenta es en Bs */}
              {selectedAccount?.currency === 'VES' && (
                <div
                  className="border border-[var(--border)] rounded-2xl p-3.5 space-y-2.5"
                  style={{ background: 'var(--surface-2)' }}
                >
                  <p className="text-[11px] font-medium text-[var(--muted)]">
                    Calcular desde divisas (opcional)
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRateModeChange('USD_BCV')}
                      className={`py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                        rateMode === 'USD_BCV'
                          ? 'border-emerald-500/60'
                          : 'border-[var(--border)] text-[var(--muted)]'
                      }`}
                      style={
                        rateMode === 'USD_BCV'
                          ? {
                              background: 'var(--accent-soft)',
                              color: 'var(--accent-text)',
                            }
                          : undefined
                      }
                    >
                      USD BCV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateModeChange('EUR_BCV')}
                      className={`py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                        rateMode === 'EUR_BCV'
                          ? 'border-sky-500/60'
                          : 'border-[var(--border)] text-[var(--muted)]'
                      }`}
                      style={
                        rateMode === 'EUR_BCV'
                          ? {
                              background: 'var(--sky-soft)',
                              color: 'var(--sky-text)',
                            }
                          : undefined
                      }
                    >
                      EUR BCV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateModeChange('MANUAL')}
                      className={`py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                        rateMode === 'MANUAL'
                          ? 'border-amber-500/60'
                          : 'border-[var(--border)] text-[var(--muted)]'
                      }`}
                      style={
                        rateMode === 'MANUAL'
                          ? {
                              background: 'var(--amber-soft)',
                              color: 'var(--amber-text)',
                            }
                          : undefined
                      }
                    >
                      Manual
                    </button>
                  </div>

                  {rateMode === 'MANUAL' && (
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Escribe la tasa (Bs por divisa)"
                      value={manualRate}
                      onChange={(e) => {
                        const nextRateStr = e.target.value;
                        setManualRate(nextRateStr);
                        const nextR = Number(nextRateStr);
                        const foreignNum = Number(txForeignRef);
                        if (foreignNum > 0 && nextR > 0) {
                          setTxAmount((foreignNum * nextR).toFixed(2));
                        }
                      }}
                      className="fintech-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                    />
                  )}

                  <input
                    type="number"
                    step="0.01"
                    placeholder={`¿Precio en ${rateMode === 'EUR_BCV' ? 'EUR' : 'USD'}? Ej: 15`}
                    value={txForeignRef}
                    onChange={(e) => handleForeignRefChange(e.target.value)}
                    className="fintech-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Monto ({selectedAccount?.currency || 'USD'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="0.00"
                  className="fintech-input w-full rounded-2xl px-4 py-3 text-xl font-bold tabular-nums"
                />
                {selectedAccount?.currency === 'VES' &&
                  Number(txAmount) > 0 &&
                  usdBcv > 0 && (
                    <p className="text-[11px] text-[var(--muted)] tabular-nums mt-1">
                      Equivalente histórico: $
                      {(Number(txAmount) / usdBcv).toFixed(2)} USD BCV
                    </p>
                  )}
              </div>

              {(txType === 'income' || txType === 'expense') && (
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Categoría
                  </label>
                  <select
                    value={txCategoryId}
                    onChange={(e) => setTxCategoryId(e.target.value)}
                    className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  >
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {txType === 'savings_deposit' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Fondo de ahorro destino
                  </label>
                  {savings.length === 0 ? (
                    <p className="text-xs text-[var(--muted)] py-1">
                      Primero crea un fondo en la pestaña Ahorros.
                    </p>
                  ) : (
                    <select
                      value={txGoalId}
                      onChange={(e) => setTxGoalId(e.target.value)}
                      required
                      className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                    >
                      {savings.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.currency})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {txType === 'transfer' &&
                (accounts.length < 2 ? (
                  <p className="text-xs text-[var(--muted)]">
                    Necesitas al menos 2 cuentas para registrar un cambio o transferencia.
                  </p>
                ) : (
                  <div className="space-y-2">
  <div className="grid grid-cols-2 gap-3">
    <div>
      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
        Cuenta destino
      </label>
      <select
        value={txDestAccountId}
        onChange={(e) => setTxDestAccountId(e.target.value)}
        required
        className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
      >
        {accounts
          .filter((a) => a.id !== txAccountId)
          .map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name} ({acc.currency})
            </option>
          ))}
      </select>
    </div>
    <div>
      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
        Monto recibido
      </label>
      <input
        type="number"
        step="0.01"
        required
        value={txDestAmount}
        onChange={(e) => setTxDestAmount(e.target.value)}
        placeholder="Ej: Bs recibidos"
        className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm tabular-nums"
      />
    </div>
  </div>
  {(() => {
    const destAcc = accounts.find((a) => a.id === txDestAccountId);
    const srcNum = Number(txAmount);
    const dstNum = Number(txDestAmount);
    if (
      selectedAccount &&
      destAcc &&
      selectedAccount.currency !== destAcc.currency &&
      srcNum > 0 &&
      dstNum > 0
    ) {
      const implied =
        destAcc.currency === 'VES'
          ? `${(dstNum / srcNum).toFixed(2)} Bs / ${selectedAccount.currency}`
          : selectedAccount.currency === 'VES'
            ? `${(srcNum / dstNum).toFixed(2)} Bs / ${destAcc.currency}`
            : `1 ${selectedAccount.currency} = ${(dstNum / srcNum).toFixed(4)} ${destAcc.currency}`;
      return (
        <p className="text-[11px] text-[var(--muted)] tabular-nums">
          Tasa real del cambio: <strong>{implied}</strong>
        </p>
      );
    }
    return null;
  })()}
</div>
                ))}

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Nota (opcional)
                </label>
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="Ej: Supermercado, Pago Móvil..."
                  className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={
                  saving ||
                  (txType === 'savings_deposit' && savings.length === 0) ||
                  (txType === 'transfer' && accounts.length < 2)
                }
                className="w-full bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 font-semibold py-3.5 rounded-2xl shadow-lg shadow-emerald-500/20 disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar movimiento'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NUEVA / EDITAR CUENTA */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[var(--surface-solid)] border border-[var(--border)] rounded-[28px] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">
                {editingAccount ? 'Editar cuenta' : 'Nueva cuenta'}
              </h3>
              <button
                onClick={() => {
                  setShowAccountModal(false);
                  setEditingAccount(null);
                }}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3.5">
              <input
                type="text"
                required
                placeholder="Ej: Banesco Bs, Efectivo USD"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={accCurrency}
                  disabled={
                    Boolean(editingAccount) &&
                    accountHasTransactions(editingAccount!.id)
                  }
                  onChange={(e) => setAccCurrency(e.target.value as Currency)}
                  className="fintech-input rounded-2xl px-3 py-2.5 text-sm disabled:opacity-50"
                >
                  <option value="USD">USD ($)</option>
                  <option value="VES">Bolívares (Bs)</option>
                  <option value="EUR">Euros (€)</option>
                  <option value="USDT">USDT</option>
                </select>
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as AccountType)}
                  className="fintech-input rounded-2xl px-3 py-2.5 text-sm"
                >
                  <option value="bank">Banco</option>
                  <option value="cash">Efectivo</option>
                  <option value="wallet">Billetera</option>
                  <option value="other">Otro</option>
                </select>
              </div>
              {editingAccount && accountHasTransactions(editingAccount.id) && (
                <p className="text-[11px] text-[var(--muted)]">
                  La moneda no puede cambiarse porque esta cuenta ya tiene movimientos.
                </p>
              )}
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Saldo inicial
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Saldo inicial"
                  value={accInitial}
                  onChange={(e) => setAccInitial(e.target.value)}
                  className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 font-semibold py-3 rounded-2xl disabled:opacity-50"
              >
                {saving
                  ? 'Guardando...'
                  : editingAccount
                    ? 'Guardar cambios'
                    : 'Crear cuenta'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}