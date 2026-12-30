'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type {
  Account,
  Category,
  Currency,
  Debt,
  DebtDirection,
  DebtFrequency,
  DebtInstallment,
} from '@/types/finance';

type RateMode = 'USD_BCV' | 'EUR_BCV' | 'MANUAL';
type NewDebtMode = 'installments' | 'flexible';

type PayTarget =
  | { kind: 'installment'; debt: Debt; inst: DebtInstallment }
  | { kind: 'flexible'; debt: Debt; pendingAmount: number };

interface DebtsSectionProps {
  debts: Debt[];
  installments: DebtInstallment[];
  accounts: Account[];
  categories: Category[];
  usdBcv: number;
  eurBcv: number;
  todayVE: string;
  hideBalances: boolean;
  fmt: (amount: number, currency: Currency) => string;
  toUsd: (amount: number, currency: Currency) => number;
  onRefresh: () => Promise<void>;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetMonth = m - 1 + months;
  const lastDay = new Date(Date.UTC(y, targetMonth + 1, 0)).getUTCDate();
  const dt = new Date(Date.UTC(y, targetMonth, Math.min(d, lastDay)));
  return dt.toISOString().slice(0, 10);
}

export default function DebtsSection({
  debts,
  installments,
  accounts,
  categories,
  usdBcv,
  eurBcv,
  todayVE,
  hideBalances,
  fmt,
  toUsd,
  onRefresh,
}: DebtsSectionProps) {
  const [viewDir, setViewDir] = useState<DebtDirection>('owed');
  const [statusFilter, setStatusFilter] = useState<'active' | 'paid'>('active');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);
  const [addingDebt, setAddingDebt] = useState<Debt | null>(null);
  const [saving, setSaving] = useState(false);

  // Formulario nueva deuda / nuevo préstamo
  const [newDir, setNewDir] = useState<DebtDirection>('owed');
  const [newMode, setNewMode] = useState<NewDebtMode>('installments');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('Cashea');
  const [paymentMethod, setPaymentMethod] = useState('Pago Móvil');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [totalPurchase, setTotalPurchase] = useState('');
  const [initialPayment, setInitialPayment] = useState('0');
  const [installmentsCount, setInstallmentsCount] = useState('3');
  const [alreadyPaidCount, setAlreadyPaidCount] = useState('0');
  const [frequency, setFrequency] = useState<
    'biweekly' | 'every_15_days' | 'monthly'
  >('biweekly');
  const [startDate, setStartDate] = useState(todayVE);

  // Registro opcional en cuentas al crear
  const [recordAccountMove, setRecordAccountMove] = useState(false);
  const [initAccountId, setInitAccountId] = useState(accounts[0]?.id || '');
  const [initRateMode, setInitRateMode] = useState<RateMode>('USD_BCV');
  const [initManualRate, setInitManualRate] = useState('');
  const [initCategoryId, setInitCategoryId] = useState('');

  // Formulario sumar más monto a una deuda/préstamo flexible
  const [addAmount, setAddAmount] = useState('');
  const [addDate, setAddDate] = useState(todayVE);
  const [addMethod, setAddMethod] = useState('Pago Móvil');
  const [addRecordMove, setAddRecordMove] = useState(false);
  const [addAccountId, setAddAccountId] = useState(accounts[0]?.id || '');
  const [addRateMode, setAddRateMode] = useState<RateMode>('USD_BCV');
  const [addManualRate, setAddManualRate] = useState('');

  // Formulario pagar cuota / abonar / cobrar
  const [payAccountId, setPayAccountId] = useState(accounts[0]?.id || '');
  const [payDate, setPayDate] = useState(todayVE);
  const [payRateMode, setPayRateMode] = useState<RateMode>('USD_BCV');
  const [payManualRate, setPayManualRate] = useState('');
  const [payAppliedDebtAmt, setPayAppliedDebtAmt] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payCategoryId, setPayCategoryId] = useState('');

  const mask = (text: string) => (hideBalances ? '•••••' : text);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );

  const getDir = (d: Debt): DebtDirection => d.direction || 'owed';

  const pendingInstallments = useMemo(
    () =>
      installments
        .filter((i) => i.status === 'pending')
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [installments]
  );

  const { totalOwedUsd, totalLentUsd } = useMemo(() => {
    let owed = 0;
    let lent = 0;
    for (const inst of pendingInstallments) {
      const debt = debts.find((d) => d.id === inst.debt_id);
      if (!debt) continue;
      const usdVal = toUsd(Number(inst.amount), debt.currency);
      if (getDir(debt) === 'lent') lent += usdVal;
      else owed += usdVal;
    }
    return { totalOwedUsd: owed, totalLentUsd: lent };
  }, [pendingInstallments, debts, toUsd]);

  const dirDebts = useMemo(
    () => debts.filter((d) => getDir(d) === viewDir),
    [debts, viewDir]
  );

  const activeDebts = useMemo(
    () => dirDebts.filter((d) => d.status !== 'paid'),
    [dirDebts]
  );

  const paidDebts = useMemo(
    () => dirDebts.filter((d) => d.status === 'paid'),
    [dirDebts]
  );

  const visibleDebts = statusFilter === 'active' ? activeDebts : paidDebts;

  const nextDue = useMemo(() => {
    return (
      pendingInstallments.find((inst) => {
        const d = debts.find((x) => x.id === inst.debt_id);
        return d && getDir(d) === viewDir && d.frequency !== 'flexible';
      }) || null
    );
  }, [pendingInstallments, debts, viewDir]);

  const nextDueDebt = nextDue
    ? debts.find((d) => d.id === nextDue.debt_id) || null
    : null;

  // Cálculos de vista previa en el modal de creación
  const totalCountNum = Math.max(1, parseInt(installmentsCount, 10) || 1);
  const clampedPaidNum =
    newMode === 'installments'
      ? Math.min(Math.max(0, parseInt(alreadyPaidCount, 10) || 0), totalCountNum - 1)
      : 0;

  const financedPreview =
    newMode === 'flexible'
      ? Math.max(0, Number(totalPurchase || 0))
      : Math.max(0, Number(totalPurchase || 0) - Number(initialPayment || 0));

  const perInstallmentPreview =
    totalCountNum > 0 ? financedPreview / totalCountNum : 0;

  const remainingInstallmentsPreview = Math.max(1, totalCountNum - clampedPaidNum);
  const remainingAmountPreview =
    newMode === 'flexible'
      ? financedPreview
      : Math.max(0, financedPreview - perInstallmentPreview * clampedPaidNum);

  function getRate(mode: RateMode, manualVal: string): number {
    if (mode === 'USD_BCV') return usdBcv || 1;
    if (mode === 'EUR_BCV') return eurBcv || 1;
    return Number(manualVal) > 0 ? Number(manualVal) : usdBcv || 1;
  }

  function computeAccountAmount(
    debtCurrency: Currency,
    debtAmount: number,
    accCurrency: Currency,
    mode: RateMode,
    manualVal: string
  ): string {
    if (!debtAmount || debtAmount <= 0) return '';
    if (accCurrency === debtCurrency) return debtAmount.toFixed(2);
    const rate = getRate(mode, manualVal);
    if (
      accCurrency === 'VES' &&
      (debtCurrency === 'USD' || debtCurrency === 'USDT')
    ) {
      return (debtAmount * rate).toFixed(2);
    }
    if (accCurrency === 'VES' && debtCurrency === 'EUR') {
      const eurRate = mode === 'MANUAL' ? rate : eurBcv || rate;
      return (debtAmount * eurRate).toFixed(2);
    }
    if (
      (accCurrency === 'USD' || accCurrency === 'USDT') &&
      debtCurrency === 'VES'
    ) {
      return rate > 0 ? (debtAmount / rate).toFixed(2) : debtAmount.toFixed(2);
    }
    return debtAmount.toFixed(2);
  }

  function openNewModal(dir: DebtDirection) {
    const defaultMode: NewDebtMode = dir === 'lent' ? 'flexible' : 'installments';
    setNewDir(dir);
    setNewMode(defaultMode);
    setTitle('');
    setProvider(dir === 'lent' ? 'Préstamo' : 'Cashea');
    setPaymentMethod('Pago Móvil');
    setCurrency('USD');
    setTotalPurchase('');
    setInitialPayment('0');
    setInstallmentsCount('3');
    setAlreadyPaidCount('0');
    setFrequency('biweekly');
    setStartDate(todayVE);
    setRecordAccountMove(false);
    setInitAccountId(accounts[0]?.id || '');
    setInitRateMode('USD_BCV');
    setInitManualRate('');
    setInitCategoryId(expenseCategories[0]?.id || '');
    setShowNewModal(true);
  }

  function openAddToDebtModal(debt: Debt) {
    setAddingDebt(debt);
    setAddAmount('');
    setAddDate(todayVE);
    setAddMethod(debt.payment_method || 'Pago Móvil');
    setAddRecordMove(false);
    setAddRateMode(debt.currency === 'EUR' ? 'EUR_BCV' : 'USD_BCV');
    setAddManualRate('');
    const matchingAcc = accounts.find((a) => a.currency === debt.currency);
    setAddAccountId(matchingAcc?.id || accounts[0]?.id || '');
  }

  function openPayModal(target: PayTarget) {
    const debt = target.debt;
    const isLent = getDir(debt) === 'lent';
    const baseDebtAmt =
      target.kind === 'installment'
        ? Number(target.inst.amount)
        : Number(target.pendingAmount);

    const matchingAcc =
      accounts.find((a) => a.currency === debt.currency) || accounts[0];
    const defaultMode: RateMode = debt.currency === 'EUR' ? 'EUR_BCV' : 'USD_BCV';

    setPayTarget(target);
    setPayAccountId(matchingAcc?.id || '');
    setPayDate(todayVE);
    setPayRateMode(defaultMode);
    setPayManualRate('');
    setPayAppliedDebtAmt(baseDebtAmt.toFixed(2));
    setPayCategoryId(
      isLent ? incomeCategories[0]?.id || '' : expenseCategories[0]?.id || ''
    );

    if (matchingAcc) {
      setPayAmount(
        computeAccountAmount(
          debt.currency,
          baseDebtAmt,
          matchingAcc.currency,
          defaultMode,
          ''
        )
      );
    } else {
      setPayAmount(baseDebtAmt.toFixed(2));
    }
  }

  async function handleCreateDebt(e: React.FormEvent) {
    e.preventDefault();
    const total = Number(totalPurchase);
    if (!title.trim() || total <= 0) return;

    const isFlexible = newMode === 'flexible';
    const isLent = newDir === 'lent';
    const initial = isFlexible || isLent ? 0 : Number(initialPayment || 0);
    const count = isFlexible ? 1 : totalCountNum;
    const paidNum = isFlexible ? 0 : clampedPaidNum;
    const financed = Number((total - initial).toFixed(2));
    const freqValue: DebtFrequency = isFlexible ? 'flexible' : frequency;

    if (financed <= 0) return;

    setSaving(true);

    const { data: createdDebt, error } = await supabase
      .from('debts')
      .insert({
        direction: newDir,
        payment_method: isLent ? paymentMethod.trim() || null : null,
        title: title.trim(),
        provider: isLent ? 'Préstamo' : provider.trim() || 'Otro',
        currency,
        total_purchase: total,
        initial_payment: initial,
        total_debt: financed,
        installments_count: count,
        frequency: freqValue,
        start_date: startDate,
        status: 'active',
      })
      .select('*')
      .single();
      
    if (error) {
      alert(`No se pudo crear la deuda: ${error.message}`);
      setSaving(false);
      return;
    }

    if (!error && createdDebt) {
      if (isFlexible) {
        await supabase.from('debt_installments').insert({
          debt_id: createdDebt.id,
          installment_number: 1,
          due_date: startDate,
          amount: financed,
          status: 'pending',
        });
      } else {
        const baseAmount = Math.floor((financed / count) * 100) / 100;
        const rows = Array.from({ length: count }, (_, idx) => {
          const num = idx + 1;
          const isLast = num === count;
          const amount = isLast
            ? Number((financed - baseAmount * (count - 1)).toFixed(2))
            : baseAmount;
          const dueDate =
            frequency === 'biweekly'
              ? addDays(startDate, num * 14)
              : frequency === 'every_15_days'
                ? addDays(startDate, num * 15)
                : addMonths(startDate, num);
          const isAlreadyPaid = num <= paidNum;

          return {
            debt_id: createdDebt.id,
            installment_number: num,
            due_date: dueDate,
            amount,
            status: isAlreadyPaid ? 'paid' : 'pending',
            paid_at: isAlreadyPaid ? dueDate : null,
          };
        });

        await supabase.from('debt_installments').insert(rows);
      }

      // Movimiento opcional en cuentas (préstamo otorgado, inicial pagada o préstamo recibido)
      if (recordAccountMove && initAccountId) {
        const acc = accounts.find((a) => a.id === initAccountId);
        const moveBaseAmount = isLent
          ? financed
          : isFlexible
            ? financed
            : initial;

        if (acc && moveBaseAmount > 0) {
          const usedRate =
            acc.currency === 'VES' ? getRate(initRateMode, initManualRate) : 1;
          const txAmount = Number(
            computeAccountAmount(
              currency,
              moveBaseAmount,
              acc.currency,
              initRateMode,
              initManualRate
            )
          );
          const amountUsd =
            acc.currency === 'VES'
              ? usdBcv > 0
                ? Number((txAmount / usdBcv).toFixed(2))
                : 0
              : Number(toUsd(txAmount, acc.currency).toFixed(2));

          const txType = isLent
            ? 'expense'
            : isFlexible
              ? 'income'
              : 'expense';

          const txCategory =
            txType === 'income'
              ? incomeCategories[0]?.id || null
              : initCategoryId || expenseCategories[0]?.id || null;

          const txNotes = isLent
            ? `Préstamo a ${title.trim()} (${paymentMethod.trim() || 'Directo'})`
            : isFlexible
              ? `Préstamo recibido: ${title.trim()}`
              : `Inicial ${provider}: ${title.trim()}`;

          await supabase.from('transactions').insert({
            tx_date: startDate,
            type: txType,
            account_id: acc.id,
            amount: txAmount,
            currency: acc.currency,
            exchange_rate: usedRate,
            rate_source: acc.currency === 'VES' ? initRateMode : acc.currency,
            amount_usd: amountUsd,
            category_id: txCategory,
            notes: txNotes,
          });
        }
      }

      setViewDir(newDir);
      setStatusFilter('active');
      setExpandedId(createdDebt.id);
      setShowNewModal(false);
      await onRefresh();
    }

    setSaving(false);
  }

  async function handleAddToFlexibleDebt(e: React.FormEvent) {
    e.preventDefault();
    if (!addingDebt) return;
    const extra = Number(addAmount);
    if (!extra || extra <= 0) return;

    setSaving(true);
    const isLent = getDir(addingDebt) === 'lent';

    const debtInsts = installments.filter((i) => i.debt_id === addingDebt.id);
    const pendingRows = debtInsts.filter((i) => i.status === 'pending');
    const currentPending = pendingRows.reduce((s, r) => s + Number(r.amount), 0);
    const nextPending = Number((currentPending + extra).toFixed(2));

    await supabase
      .from('debts')
      .update({
        total_purchase: Number(
          (Number(addingDebt.total_purchase) + extra).toFixed(2)
        ),
        total_debt: Number((Number(addingDebt.total_debt) + extra).toFixed(2)),
        status: 'active',
        ...(isLent && addMethod.trim()
          ? { payment_method: addMethod.trim() }
          : {}),
      })
      .eq('id', addingDebt.id);

    if (pendingRows.length > 0) {
      await supabase
        .from('debt_installments')
        .update({ amount: nextPending, due_date: addDate })
        .eq('id', pendingRows[0].id);

      if (pendingRows.length > 1) {
        const extraIds = pendingRows.slice(1).map((r) => r.id);
        await supabase.from('debt_installments').delete().in('id', extraIds);
      }
    } else {
      const paidCount = debtInsts.filter((i) => i.status === 'paid').length;
      await supabase.from('debt_installments').insert({
        debt_id: addingDebt.id,
        installment_number: paidCount + 1,
        due_date: addDate,
        amount: nextPending,
        status: 'pending',
      });
    }

    if (addRecordMove && addAccountId) {
      const acc = accounts.find((a) => a.id === addAccountId);
      if (acc) {
        const usedRate =
          acc.currency === 'VES' ? getRate(addRateMode, addManualRate) : 1;
        const txAmt = Number(
          computeAccountAmount(
            addingDebt.currency,
            extra,
            acc.currency,
            addRateMode,
            addManualRate
          )
        );
        const amountUsd =
          acc.currency === 'VES'
            ? usdBcv > 0
              ? Number((txAmt / usdBcv).toFixed(2))
              : 0
            : Number(toUsd(txAmt, acc.currency).toFixed(2));

        await supabase.from('transactions').insert({
          tx_date: addDate,
          type: isLent ? 'expense' : 'income',
          account_id: acc.id,
          amount: txAmt,
          currency: acc.currency,
          exchange_rate: usedRate,
          rate_source: acc.currency === 'VES' ? addRateMode : acc.currency,
          amount_usd: amountUsd,
          category_id: isLent
            ? expenseCategories[0]?.id || null
            : incomeCategories[0]?.id || null,
          notes: isLent
            ? `Préstamo adicional a ${addingDebt.title} (${addMethod.trim() || 'Directo'})`
            : `Préstamo adicional: ${addingDebt.title}`,
        });
      }
    }

    setStatusFilter('active');
    setAddingDebt(null);
    setSaving(false);
    await onRefresh();
  }

  async function handleConfirmPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    const acc = accounts.find((a) => a.id === payAccountId);
    const numericAmount = Number(payAmount);
    if (!acc || !numericAmount || numericAmount <= 0) return;

    const debt = payTarget.debt;
    const isLent = getDir(debt) === 'lent';
    const appliedToDebt =
      payTarget.kind === 'flexible'
        ? Number(payAppliedDebtAmt)
        : Number(payTarget.inst.amount);

    if (!appliedToDebt || appliedToDebt <= 0) return;

    setSaving(true);

    const usedRate =
      acc.currency === 'VES' ? getRate(payRateMode, payManualRate) : 1;
    const amountUsd =
      acc.currency === 'VES'
        ? usdBcv > 0
          ? Number((numericAmount / usdBcv).toFixed(2))
          : 0
        : Number(toUsd(numericAmount, acc.currency).toFixed(2));

    const txNote = isLent
      ? payTarget.kind === 'flexible'
        ? `Cobro préstamo: ${debt.title}`
        : `Cobro cuota ${payTarget.inst.installment_number}/${debt.installments_count} - ${debt.title}`
      : payTarget.kind === 'flexible'
        ? `Abono deuda: ${debt.title}`
        : `Cuota ${payTarget.inst.installment_number}/${debt.installments_count} - ${debt.title} (${debt.provider})`;

    const { data: createdTx, error: txError } = await supabase
      .from('transactions')
      .insert({
        tx_date: payDate,
        type: isLent ? 'income' : 'expense',
        account_id: acc.id,
        amount: numericAmount,
        currency: acc.currency,
        exchange_rate: usedRate,
        rate_source: acc.currency === 'VES' ? payRateMode : acc.currency,
        amount_usd: amountUsd,
        category_id: payCategoryId || null,
        notes: txNote,
      })
      .select('id')
      .single();

    if (!txError && createdTx) {
      if (payTarget.kind === 'installment') {
        await supabase
          .from('debt_installments')
          .update({
            status: 'paid',
            paid_at: payDate,
            transaction_id: createdTx.id,
          })
          .eq('id', payTarget.inst.id);

        const remaining = installments.filter(
          (i) =>
            i.debt_id === debt.id &&
            i.status === 'pending' &&
            i.id !== payTarget.inst.id
        );
        if (remaining.length === 0) {
          await supabase
            .from('debts')
            .update({ status: 'paid' })
            .eq('id', debt.id);
        }
      } else {
        const debtInsts = installments.filter((i) => i.debt_id === debt.id);
        const pendingRows = debtInsts.filter((i) => i.status === 'pending');
        const paidCount = debtInsts.filter((i) => i.status === 'paid').length;
        const currentPending = pendingRows.reduce((s, r) => s + Number(r.amount), 0);
        const nextRemaining = Number((currentPending - appliedToDebt).toFixed(2));

        if (pendingRows.length > 1) {
          const extraIds = pendingRows.slice(1).map((r) => r.id);
          await supabase.from('debt_installments').delete().in('id', extraIds);
        }

        if (nextRemaining <= 0.009) {
          if (pendingRows[0]) {
            await supabase
              .from('debt_installments')
              .update({
                installment_number: paidCount + 1,
                amount: currentPending,
                status: 'paid',
                paid_at: payDate,
                transaction_id: createdTx.id,
              })
              .eq('id', pendingRows[0].id);
          }
          await supabase
            .from('debts')
            .update({ status: 'paid' })
            .eq('id', debt.id);
        } else {
          await supabase.from('debt_installments').insert({
            debt_id: debt.id,
            installment_number: paidCount + 1,
            due_date: payDate,
            amount: appliedToDebt,
            status: 'paid',
            paid_at: payDate,
            transaction_id: createdTx.id,
          });

          if (pendingRows[0]) {
            await supabase
              .from('debt_installments')
              .update({
                installment_number: paidCount + 2,
                amount: nextRemaining,
              })
              .eq('id', pendingRows[0].id);
          }
        }
      }

      setPayTarget(null);
      await onRefresh();
    }

    setSaving(false);
  }

  async function handleDeleteDebt(debt: Debt) {
    if (
      !confirm(
        `¿Eliminar "${debt.title}"? (Los movimientos ya registrados en tus cuentas se conservarán)`
      )
    ) {
      return;
    }
    await supabase.from('debts').delete().eq('id', debt.id);
    await onRefresh();
  }

  const payAccount = accounts.find((a) => a.id === payAccountId);
  const initAccount = accounts.find((a) => a.id === initAccountId);
  const addAccount = accounts.find((a) => a.id === addAccountId);
  const activeTotalUsd = viewDir === 'lent' ? totalLentUsd : totalOwedUsd;

  return (
    <section className="space-y-4">
      {/* Selector Yo debo / Me deben */}
      <div
        className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl border border-[var(--border)] fintech-card"
      >
        <button
          type="button"
          onClick={() => {
            setViewDir('owed');
            setStatusFilter('active');
            setExpandedId(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition ${
            viewDir === 'owed'
              ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-zinc-950 shadow-sm'
              : 'text-[var(--muted)]'
          }`}
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
          Yo debo
        </button>
        <button
          type="button"
          onClick={() => {
            setViewDir('lent');
            setStatusFilter('active');
            setExpandedId(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition ${
            viewDir === 'lent'
              ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-zinc-950 shadow-sm'
              : 'text-[var(--muted)]'
          }`}
        >
          <ArrowDownLeft className="w-3.5 h-3.5" />
          Me deben
        </button>
      </div>

      {/* Tarjeta resumen */}
      <div className="fintech-card rounded-3xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--muted)]">
              {viewDir === 'lent'
                ? 'Total por cobrar (me deben)'
                : 'Deuda total pendiente'}
            </p>
            <p
              className="text-2xl font-bold tabular-nums tracking-tight mt-0.5"
              style={{
                color:
                  viewDir === 'lent' ? 'var(--accent-text)' : 'var(--amber-text)',
              }}
            >
              {mask(fmt(activeTotalUsd, 'USD'))}
            </p>
            {usdBcv > 0 && activeTotalUsd > 0 && (
              <p className="text-[11px] text-[var(--subtle)] tabular-nums mt-0.5">
                ≈ {mask(fmt(activeTotalUsd * usdBcv, 'VES'))} a tasa USD BCV
              </p>
            )}
          </div>
          <button
            onClick={() => openNewModal(viewDir)}
            className={`flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-zinc-950 text-xs font-semibold shadow-md shrink-0 transition hover:brightness-105 ${
              viewDir === 'lent'
                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 shadow-emerald-500/20'
                : 'bg-gradient-to-r from-amber-400 to-orange-400 shadow-amber-500/20'
            }`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            {viewDir === 'lent' ? 'Prestar' : 'Nueva'}
          </button>
        </div>

        {/* Vista rápida del otro saldo */}
        <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span>
            {viewDir === 'lent'
              ? 'Tus deudas pendientes:'
              : 'Dinero que te deben:'}
          </span>
          <span
            className="font-semibold tabular-nums"
            style={{
              color:
                viewDir === 'lent' ? 'var(--amber-text)' : 'var(--accent-text)',
            }}
          >
            {mask(
              fmt(viewDir === 'lent' ? totalOwedUsd : totalLentUsd, 'USD')
            )}
          </span>
        </div>

        {nextDue && nextDueDebt && (
          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 text-[var(--muted)] min-w-0">
              <Calendar
                className="w-4 h-4 shrink-0"
                style={{
                  color:
                    viewDir === 'lent'
                      ? 'var(--accent-text)'
                      : 'var(--amber-text)',
                }}
              />
              <span className="truncate">
                {viewDir === 'lent' ? 'Próximo cobro:' : 'Próxima:'}{' '}
                <strong className="text-[var(--fg)] font-semibold">
                  {nextDueDebt.title}
                </strong>{' '}
                • {nextDue.due_date}
              </span>
            </div>
            <span
              className="font-semibold tabular-nums shrink-0"
              style={{
                color:
                  viewDir === 'lent' ? 'var(--accent-text)' : 'var(--amber-text)',
              }}
            >
              {mask(fmt(nextDue.amount, nextDueDebt.currency))}
            </span>
          </div>
        )}
      </div>

      {/* Filtro: Activas vs Historial (Pagadas / Cobradas) */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('active');
            setExpandedId(null);
          }}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
            statusFilter === 'active'
              ? 'bg-emerald-500 text-zinc-950 border-emerald-400 font-semibold'
              : 'border-[var(--border)] text-[var(--muted)] bg-[var(--surface)]'
          }`}
        >
          Activas ({activeDebts.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('paid');
            setExpandedId(null);
          }}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
            statusFilter === 'paid'
              ? 'bg-emerald-500 text-zinc-950 border-emerald-400 font-semibold'
              : 'border-[var(--border)] text-[var(--muted)] bg-[var(--surface)]'
          }`}
        >
          {viewDir === 'lent' ? 'Cobradas' : 'Pagadas'} ({paidDebts.length})
        </button>
      </div>

      {/* Listado */}
      {visibleDebts.length === 0 ? (
        <div className="fintech-card rounded-3xl p-8 text-center">
          <p className="text-sm font-medium">
            {statusFilter === 'paid'
              ? viewDir === 'lent'
                ? 'Aún no tienes préstamos cobrados'
                : 'Aún no tienes deudas pagadas'
              : viewDir === 'lent'
                ? 'Nadie te debe dinero registrado'
                : 'Sin deudas activas'}
          </p>
          <p className="text-xs text-[var(--muted)] mt-1">
            {statusFilter === 'paid'
              ? 'Aquí se guardarán automáticamente cuando completes todas las cuotas o abonos.'
              : viewDir === 'lent'
                ? 'Registra aquí el dinero que prestas, el método de pago y lleva el control de sus abonos.'
                : 'Agrega compras en cuotas (Cashea, Krece, Chollo...) o préstamos flexibles con familiares.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleDebts.map((debt) => {
            const isLent = getDir(debt) === 'lent';
            const isFlexible = debt.frequency === 'flexible';
            const debtInsts = installments
              .filter((i) => i.debt_id === debt.id)
              .sort((a, b) => a.installment_number - b.installment_number);
            const paidRows = debtInsts.filter((i) => i.status === 'paid');
            const paidAmt = paidRows.reduce((s, i) => s + Number(i.amount), 0);
            const remainingAmt = debtInsts
              .filter((i) => i.status === 'pending')
              .reduce((s, i) => s + Number(i.amount), 0);

            const pct = isFlexible
              ? Number(debt.total_debt) > 0
                ? Math.min(100, Math.round((paidAmt / Number(debt.total_debt)) * 100))
                : 0
              : Math.round((paidRows.length / debt.installments_count) * 100);

            const isOpen = expandedId === debt.id;

            return (
              <div
                key={debt.id}
                className="fintech-card rounded-3xl overflow-hidden transition"
              >
                <div
                  onClick={() => setExpandedId(isOpen ? null : debt.id)}
                  className="p-4 cursor-pointer space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded-lg text-[10px] font-semibold"
                          style={{
                            background: isLent
                              ? 'var(--accent-soft)'
                              : isFlexible
                                ? 'var(--sky-soft)'
                                : 'var(--amber-soft)',
                            color: isLent
                              ? 'var(--accent-text)'
                              : isFlexible
                                ? 'var(--sky-text)'
                                : 'var(--amber-text)',
                          }}
                        >
                          {isLent ? 'Me debe' : debt.provider}
                        </span>

                        {isLent && debt.payment_method && (
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10px] font-medium"
                            style={{
                              background: 'var(--sky-soft)',
                              color: 'var(--sky-text)',
                            }}
                          >
                            Vía {debt.payment_method}
                          </span>
                        )}

                        {isFlexible && debt.status !== 'paid' && !isLent && (
                          <span className="text-[10px] text-[var(--subtle)]">
                            Abonos libres
                          </span>
                        )}

                        {debt.status === 'paid' && (
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10px] font-semibold"
                            style={{
                              background: 'var(--accent-soft)',
                              color: 'var(--accent-text)',
                            }}
                          >
                            {isLent ? 'Cobrada' : 'Pagada'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold mt-1.5 truncate">
                        {debt.title}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-bold tabular-nums">
                          {mask(fmt(debt.status === 'paid' ? debt.total_debt : remainingAmt, debt.currency))}
                        </p>
                        <p className="text-[10px] text-[var(--muted)] tabular-nums">
                          {isFlexible
                            ? `${isLent ? 'Cobrado' : 'Abonado'}: ${mask(fmt(paidAmt, debt.currency))}`
                            : `${paidRows.length}/${debt.installments_count} cuotas`}
                        </p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--subtle)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--subtle)]" />
                      )}
                    </div>
                  </div>

                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ background: 'var(--surface-2)' }}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        debt.status === 'paid' || isLent
                          ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                          : isFlexible
                            ? 'bg-gradient-to-r from-sky-400 to-blue-500'
                            : 'bg-gradient-to-r from-amber-400 to-orange-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Detalle desplegable */}
                {isOpen && (
                  <div
                    className="border-t border-[var(--border)] px-4 py-3.5 space-y-2.5"
                    style={{ background: 'var(--surface-2)' }}
                  >
                    {isFlexible ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openAddToDebtModal(debt)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-[var(--border)] text-xs font-medium hover:border-[var(--border-strong)] transition"
                            >
                              <PlusCircle
                                className="w-3.5 h-3.5"
                                style={{
                                  color: isLent
                                    ? 'var(--accent-text)'
                                    : 'var(--sky-text)',
                                }}
                              />
                              {isLent ? 'Prestar más' : 'Sumar deuda'}
                            </button>
                            {remainingAmt > 0 && (
                              <button
                                onClick={() =>
                                  openPayModal({
                                    kind: 'flexible',
                                    debt,
                                    pendingAmount: remainingAmt,
                                  })
                                }
                                disabled={accounts.length === 0}
                                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 text-xs font-semibold disabled:opacity-40"
                              >
                                {isLent ? 'Cobrar' : 'Abonar'}
                              </button>
                            )}
                          </div>
                          <button
                            onClick={() => handleDeleteDebt(debt)}
                            className="text-[var(--subtle)] hover:text-rose-400 flex items-center gap-1 text-[11px]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Borrar
                          </button>
                        </div>

                        {paidRows.length === 0 ? (
                          <p className="text-[11px] text-[var(--muted)] py-1 tabular-nums">
                            {isLent
                              ? `Sin cobros aún • Prestado: ${mask(fmt(debt.total_debt, debt.currency))}${debt.payment_method ? ` (${debt.payment_method})` : ''}.`
                              : `Sin abonos registrados • Total prestado: ${mask(fmt(debt.total_debt, debt.currency))}.`}
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            <p className="text-[11px] text-[var(--muted)] tabular-nums">
                              {isLent ? 'Historial de cobros' : 'Historial de abonos'}{' '}
                              • Total: {mask(fmt(debt.total_debt, debt.currency))}
                            </p>
                            {paidRows.map((p, i) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between bg-[var(--surface-solid)] border border-[var(--border)] rounded-2xl px-3.5 py-2.5"
                              >
                                <div>
                                  <p className="text-xs font-medium">
                                    {isLent ? `Cobro #${i + 1}` : `Abono #${i + 1}`}
                                  </p>
                                  <p className="text-[11px] text-[var(--muted)]">
                                    {isLent ? 'Recibido' : 'Pagado'} el{' '}
                                    {p.paid_at || p.due_date}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className="text-xs font-semibold tabular-nums"
                                    style={{ color: 'var(--accent-text)' }}
                                  >
                                    {mask(fmt(p.amount, debt.currency))}
                                  </span>
                                  <CheckCircle2
                                    className="w-4 h-4"
                                    style={{ color: 'var(--accent-text)' }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-[11px] text-[var(--muted)] pb-1">
                          <span className="tabular-nums">
                            {isLent
                              ? `Total: ${mask(fmt(debt.total_debt, debt.currency))}${debt.payment_method ? ` • Vía ${debt.payment_method}` : ''}`
                              : `Compra: ${mask(fmt(debt.total_purchase, debt.currency))} • Inicial: ${mask(fmt(debt.initial_payment, debt.currency))}`}
                          </span>
                          <button
                            onClick={() => handleDeleteDebt(debt)}
                            className="text-[var(--subtle)] hover:text-rose-400 flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Borrar
                          </button>
                        </div>

                        {debtInsts.map((inst) => {
                          const isOverdue =
                            inst.status === 'pending' && inst.due_date < todayVE;
                          return (
                            <div
                              key={inst.id}
                              className="flex items-center justify-between bg-[var(--surface-solid)] border border-[var(--border)] rounded-2xl px-3.5 py-2.5"
                            >
                              <div>
                                <p className="text-xs font-medium">
                                  Cuota {inst.installment_number}/
                                  {debt.installments_count}
                                </p>
                                <p
                                  className="text-[11px]"
                                  style={{
                                    color: isOverdue
                                      ? 'var(--rose-text)'
                                      : 'var(--muted)',
                                  }}
                                >
                                  {inst.status === 'paid'
                                    ? inst.transaction_id
                                      ? `${isLent ? 'Cobrada' : 'Pagada'} el ${inst.paid_at}`
                                      : `${isLent ? 'Cobrada' : 'Pagada'} previamente (${inst.paid_at || inst.due_date})`
                                    : isOverdue
                                      ? `Vencida (${inst.due_date})`
                                      : `Vence: ${inst.due_date}`}
                                </p>
                              </div>

                              <div className="flex items-center gap-2.5">
                                <span className="text-xs font-semibold tabular-nums">
                                  {mask(fmt(inst.amount, debt.currency))}
                                </span>
                                {inst.status === 'paid' ? (
                                  <CheckCircle2
                                    className="w-4 h-4"
                                    style={{ color: 'var(--accent-text)' }}
                                  />
                                ) : (
                                  <button
                                    onClick={() =>
                                      openPayModal({
                                        kind: 'installment',
                                        debt,
                                        inst,
                                      })
                                    }
                                    disabled={accounts.length === 0}
                                    className="px-3 py-1 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 text-[11px] font-semibold disabled:opacity-40"
                                  >
                                    {isLent ? 'Cobrar' : 'Pagar'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: NUEVA DEUDA O NUEVO PRÉSTAMO */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-[var(--surface-solid)] border-t sm:border border-[var(--border)] rounded-t-[32px] sm:rounded-[32px] p-5 pb-7 max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">
                {newDir === 'lent'
                  ? 'Nuevo préstamo (me deben)'
                  : 'Nueva deuda (yo debo)'}
              </h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDebt} className="space-y-3.5">
              {/* Selector de modalidad */}
              <div
                className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl border border-[var(--border)]"
                style={{ background: 'var(--surface-input)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setNewMode('flexible');
                    if (newDir === 'owed') setProvider('Familiar');
                  }}
                  className={`py-2 rounded-xl text-xs font-semibold transition ${
                    newMode === 'flexible'
                      ? newDir === 'lent'
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-zinc-950 shadow-sm'
                        : 'bg-gradient-to-r from-sky-400 to-blue-500 text-zinc-950 shadow-sm'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {newDir === 'lent' ? 'Abonos libres' : 'Libre / Familiar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewMode('installments');
                    if (newDir === 'owed') setProvider('Cashea');
                  }}
                  className={`py-2 rounded-xl text-xs font-semibold transition ${
                    newMode === 'installments'
                      ? newDir === 'lent'
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-zinc-950 shadow-sm'
                        : 'bg-gradient-to-r from-amber-400 to-orange-400 text-zinc-950 shadow-sm'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {newDir === 'lent' ? 'En cuotas' : 'En cuotas (Apps)'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  {newDir === 'lent'
                    ? '¿A quién le prestaste? / Concepto'
                    : newMode === 'flexible'
                      ? '¿A quién le debes? / Concepto'
                      : 'Descripción / Comercio'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    newDir === 'lent'
                      ? 'Ej: Hermana, Amiga Ana...'
                      : newMode === 'flexible'
                        ? 'Ej: Mamá, Préstamo para cauchos...'
                        : 'Ej: Mercado, Zapatos...'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {newDir === 'lent' ? (
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      Método en que prestas
                    </label>
                    <input
                      type="text"
                      list="lend-methods"
                      required
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      placeholder="Ej: Pago Móvil, Efectivo..."
                      className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                    />
                    <datalist id="lend-methods">
                      <option value="Pago Móvil" />
                      <option value="Efectivo USD" />
                      <option value="Efectivo Bs" />
                      <option value="Transferencia" />
                      <option value="Zelle" />
                      <option value="Binance / USDT" />
                      <option value="PayPal" />
                    </datalist>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      App / Proveedor
                    </label>
                    <input
                      type="text"
                      list="debt-providers"
                      required
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      placeholder="Ej: Cashea, Krece, Chollo..."
                      className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                    />
                    <datalist id="debt-providers">
                      <option value="Cashea" />
                      <option value="Krece" />
                      <option value="Chollo" />
                      <option value="Weppa" />
                      <option value="Familiar" />
                      <option value="Préstamo" />
                      <option value="Tarjeta" />
                    </datalist>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Moneda
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="USDT">USDT</option>
                    <option value="VES">Bolívares (Bs)</option>
                  </select>
                </div>
              </div>

              {newMode === 'flexible' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      {newDir === 'lent' ? 'Monto prestado' : 'Monto que debes'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Ej: 25"
                      value={totalPurchase}
                      onChange={(e) => setTotalPurchase(e.target.value)}
                      className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      Fecha
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className={`grid gap-3 ${
                      newDir === 'lent' ? 'grid-cols-2' : 'grid-cols-2'
                    }`}
                  >
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        {newDir === 'lent'
                          ? 'Monto total prestado'
                          : 'Monto total compra'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        placeholder="Ej: 100"
                        value={totalPurchase}
                        onChange={(e) => setTotalPurchase(e.target.value)}
                        className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm tabular-nums"
                      />
                    </div>
                    {newDir === 'owed' ? (
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                          Inicial pagada
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Ej: 40"
                          value={initialPayment}
                          onChange={(e) => setInitialPayment(e.target.value)}
                          className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm tabular-nums"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                          Fecha inicial
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        Total cuotas
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="48"
                        required
                        value={installmentsCount}
                        onChange={(e) => setInstallmentsCount(e.target.value)}
                        className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        Ya pagadas
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={Math.max(0, totalCountNum - 1)}
                        value={alreadyPaidCount}
                        onChange={(e) => setAlreadyPaidCount(e.target.value)}
                        placeholder="0"
                        className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        Frecuencia
                      </label>
                      <select
                        value={frequency}
                        onChange={(e) =>
                          setFrequency(
                            e.target.value as
                              | 'biweekly'
                              | 'every_15_days'
                              | 'monthly'
                          )
                        }
                        className="fintech-input w-full rounded-2xl px-2 py-2.5 text-xs"
                      >
                        <option value="biweekly">14 días</option>
                        <option value="every_15_days">15 días</option>
                        <option value="monthly">Mensual</option>
                      </select>
                    </div>
                  </div>

                  {newDir === 'owed' && (
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        Fecha de la compra (para calcular vencimientos)
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  )}

                  {financedPreview > 0 && (
                    <div
                      className="border border-[var(--border)] rounded-2xl p-3 text-xs space-y-1 tabular-nums"
                      style={{ background: 'var(--surface-2)' }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--muted)]">
                          Financiado: {fmt(financedPreview, currency)}
                        </span>
                        <span
                          className="font-semibold"
                          style={{
                            color:
                              newDir === 'lent'
                                ? 'var(--accent-text)'
                                : 'var(--amber-text)',
                          }}
                        >
                          {totalCountNum} × {fmt(perInstallmentPreview, currency)}
                        </span>
                      </div>
                      {clampedPaidNum > 0 && (
                        <p
                          className="text-[11px] font-medium"
                          style={{ color: 'var(--accent-text)' }}
                        >
                          Quedan {remainingInstallmentsPreview} cuotas pendientes (
                          {fmt(remainingAmountPreview, currency)}) • Las{' '}
                          {clampedPaidNum} ya pagadas no descuentan tus cuentas.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Movimiento opcional en cuentas */}
              {accounts.length > 0 &&
                (newDir === 'lent' ||
                  newMode === 'flexible' ||
                  Number(initialPayment) > 0) && (
                  <div
                    className="border border-[var(--border)] rounded-2xl p-3.5 space-y-2.5"
                    style={{ background: 'var(--surface-2)' }}
                  >
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={recordAccountMove}
                        onChange={(e) => setRecordAccountMove(e.target.checked)}
                        className="rounded accent-emerald-500"
                      />
                      {newDir === 'lent'
                        ? 'Descontar este préstamo de una de mis cuentas (si salió hoy)'
                        : newMode === 'flexible'
                          ? 'Sumar este dinero a una de mis cuentas (ingreso)'
                          : 'Descontar la inicial de una cuenta como gasto'}
                    </label>

                    {recordAccountMove && (
                      <div className="space-y-2 pt-1">
                        <select
                          value={initAccountId}
                          onChange={(e) => setInitAccountId(e.target.value)}
                          className="fintech-input w-full rounded-xl px-3 py-2 text-xs"
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.currency})
                            </option>
                          ))}
                        </select>

                        {initAccount && initAccount.currency !== currency && (
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['USD_BCV', 'EUR_BCV', 'MANUAL'] as RateMode[]).map(
                              (m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setInitRateMode(m)}
                                  className={`py-1.5 rounded-xl text-[11px] font-medium border transition ${
                                    initRateMode === m
                                      ? 'border-emerald-500/60'
                                      : 'border-[var(--border)] text-[var(--muted)]'
                                  }`}
                                  style={
                                    initRateMode === m
                                      ? {
                                          background: 'var(--accent-soft)',
                                          color: 'var(--accent-text)',
                                        }
                                      : undefined
                                  }
                                >
                                  {m === 'USD_BCV'
                                    ? 'USD BCV'
                                    : m === 'EUR_BCV'
                                      ? 'EUR BCV'
                                      : 'Manual'}
                                </button>
                              )
                            )}
                          </div>
                        )}

                        {initAccount &&
                          initAccount.currency !== currency &&
                          initRateMode === 'MANUAL' && (
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Tasa manual (Bs)"
                              value={initManualRate}
                              onChange={(e) => setInitManualRate(e.target.value)}
                              className="fintech-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                            />
                          )}

                        {(newDir === 'lent' || newMode === 'installments') && (
                          <select
                            value={initCategoryId}
                            onChange={(e) => setInitCategoryId(e.target.value)}
                            className="fintech-input w-full rounded-xl px-3 py-2 text-xs"
                          >
                            {expenseCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}
                  </div>
                )}

              <button
                type="submit"
                disabled={saving || financedPreview <= 0}
                className={`w-full font-semibold py-3.5 rounded-2xl text-zinc-950 shadow-lg transition disabled:opacity-50 ${
                  newDir === 'lent'
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 shadow-emerald-500/20'
                    : newMode === 'flexible'
                      ? 'bg-gradient-to-r from-sky-400 to-blue-500 shadow-sky-500/20'
                      : 'bg-gradient-to-r from-amber-400 to-orange-400 shadow-amber-500/20'
                }`}
              >
                {saving
                  ? 'Guardando...'
                  : newDir === 'lent'
                    ? 'Guardar préstamo'
                    : newMode === 'flexible'
                      ? 'Guardar deuda libre'
                      : 'Crear plan de cuotas'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUMAR MONTO A DEUDA O PRÉSTAMO FLEXIBLE */}
      {addingDebt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[var(--surface-solid)] border border-[var(--border)] rounded-[28px] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold">
                  {getDir(addingDebt) === 'lent'
                    ? 'Prestar monto adicional'
                    : 'Sumar a deuda'}
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  {addingDebt.title} ({addingDebt.currency})
                </p>
              </div>
              <button
                onClick={() => setAddingDebt(null)}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddToFlexibleDebt} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Monto adicional ({addingDebt.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Ej: 15"
                  value={addAmount}
                  onChange={(e) => setAddAmount(e.target.value)}
                  className="fintech-input w-full rounded-2xl px-3.5 py-3 text-lg font-bold tabular-nums"
                />
              </div>

              {getDir(addingDebt) === 'lent' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Método de pago
                  </label>
                  <input
                    type="text"
                    list="lend-methods-add"
                    value={addMethod}
                    onChange={(e) => setAddMethod(e.target.value)}
                    placeholder="Ej: Pago Móvil, Efectivo..."
                    className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  />
                  <datalist id="lend-methods-add">
                    <option value="Pago Móvil" />
                    <option value="Efectivo USD" />
                    <option value="Efectivo Bs" />
                    <option value="Transferencia" />
                    <option value="Zelle" />
                    <option value="Binance / USDT" />
                  </datalist>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={addDate}
                  onChange={(e) => setAddDate(e.target.value)}
                  className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {accounts.length > 0 && (
                <div
                  className="border border-[var(--border)] rounded-2xl p-3 space-y-2"
                  style={{ background: 'var(--surface-2)' }}
                >
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addRecordMove}
                      onChange={(e) => setAddRecordMove(e.target.checked)}
                      className="rounded accent-emerald-500"
                    />
                    {getDir(addingDebt) === 'lent'
                      ? 'Descontar de una de mis cuentas'
                      : 'Sumar a una cuenta (ingreso)'}
                  </label>
                  {addRecordMove && (
                    <div className="space-y-2">
                      <select
                        value={addAccountId}
                        onChange={(e) => setAddAccountId(e.target.value)}
                        className="fintech-input w-full rounded-xl px-3 py-2 text-xs"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.currency})
                          </option>
                        ))}
                      </select>

                      {addAccount && addAccount.currency !== addingDebt.currency && (
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['USD_BCV', 'EUR_BCV', 'MANUAL'] as RateMode[]).map(
                            (m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setAddRateMode(m)}
                                className={`py-1.5 rounded-xl text-[11px] font-medium border ${
                                  addRateMode === m
                                    ? 'border-emerald-500/60'
                                    : 'border-[var(--border)] text-[var(--muted)]'
                                }`}
                                style={
                                  addRateMode === m
                                    ? {
                                        background: 'var(--accent-soft)',
                                        color: 'var(--accent-text)',
                                      }
                                    : undefined
                                }
                              >
                                {m === 'USD_BCV'
                                  ? 'USD BCV'
                                  : m === 'EUR_BCV'
                                    ? 'EUR BCV'
                                    : 'Manual'}
                              </button>
                            )
                          )}
                        </div>
                      )}

                      {addAccount &&
                        addAccount.currency !== addingDebt.currency &&
                        addRateMode === 'MANUAL' && (
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Tasa manual (Bs)"
                            value={addManualRate}
                            onChange={(e) => setAddManualRate(e.target.value)}
                            className="fintech-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                          />
                        )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className={`w-full text-zinc-950 font-semibold py-3 rounded-2xl disabled:opacity-50 ${
                  getDir(addingDebt) === 'lent'
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                    : 'bg-gradient-to-r from-sky-400 to-blue-500'
                }`}
              >
                {saving ? 'Guardando...' : 'Agregar al saldo'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PAGAR CUOTA / ABONAR / COBRAR */}
      {payTarget && (() => {
        const isLent = getDir(payTarget.debt) === 'lent';
        const categoryList = isLent ? incomeCategories : expenseCategories;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
            <div className="w-full max-w-md bg-[var(--surface-solid)] border-t sm:border border-[var(--border)] rounded-t-[32px] sm:rounded-[32px] p-5 pb-7 shadow-2xl">
              <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold">
                    {isLent
                      ? payTarget.kind === 'flexible'
                        ? 'Registrar cobro'
                        : `Cobrar cuota ${payTarget.inst.installment_number}/${payTarget.debt.installments_count}`
                      : payTarget.kind === 'flexible'
                        ? 'Registrar abono'
                        : `Pagar cuota ${payTarget.inst.installment_number}/${payTarget.debt.installments_count}`}
                  </h3>
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    {payTarget.debt.title} • Pendiente:{' '}
                    {fmt(
                      payTarget.kind === 'flexible'
                        ? payTarget.pendingAmount
                        : payTarget.inst.amount,
                      payTarget.debt.currency
                    )}
                  </p>
                </div>
                <button
                  onClick={() => setPayTarget(null)}
                  className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmPayment} className="space-y-3.5">
                {payTarget.kind === 'flexible' && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      {isLent
                        ? `¿Cuánto te están pagando? (${payTarget.debt.currency})`
                        : `¿Cuánto abonas a la deuda? (${payTarget.debt.currency})`}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      max={payTarget.pendingAmount}
                      required
                      value={payAppliedDebtAmt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPayAppliedDebtAmt(val);
                        if (payAccount) {
                          setPayAmount(
                            computeAccountAmount(
                              payTarget.debt.currency,
                              Number(val),
                              payAccount.currency,
                              payRateMode,
                              payManualRate
                            )
                          );
                        }
                      }}
                      className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-base font-bold tabular-nums"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      {isLent ? 'Cuenta donde recibes' : 'Cuenta de pago'}
                    </label>
                    <select
                      value={payAccountId}
                      onChange={(e) => {
                        const nextAccId = e.target.value;
                        setPayAccountId(nextAccId);
                        const nextAcc = accounts.find((a) => a.id === nextAccId);
                        const debtAmt =
                          payTarget.kind === 'flexible'
                            ? Number(payAppliedDebtAmt)
                            : Number(payTarget.inst.amount);
                        if (nextAcc) {
                          setPayAmount(
                            computeAccountAmount(
                              payTarget.debt.currency,
                              debtAmt,
                              nextAcc.currency,
                              payRateMode,
                              payManualRate
                            )
                          );
                        }
                      }}
                      className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      {isLent ? 'Fecha de cobro' : 'Fecha de pago'}
                    </label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {payAccount && payAccount.currency !== payTarget.debt.currency && (
                  <div
                    className="border border-[var(--border)] rounded-2xl p-3 space-y-2"
                    style={{ background: 'var(--surface-2)' }}
                  >
                    <p className="text-[11px] text-[var(--muted)]">
                      Tasa aplicada para la conversión
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['USD_BCV', 'EUR_BCV', 'MANUAL'] as RateMode[]).map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setPayRateMode(mode);
                              const debtAmt =
                                payTarget.kind === 'flexible'
                                  ? Number(payAppliedDebtAmt)
                                  : Number(payTarget.inst.amount);
                              setPayAmount(
                                computeAccountAmount(
                                  payTarget.debt.currency,
                                  debtAmt,
                                  payAccount.currency,
                                  mode,
                                  payManualRate
                                )
                              );
                            }}
                            className={`py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                              payRateMode === mode
                                ? 'border-emerald-500/60'
                                : 'border-[var(--border)] text-[var(--muted)]'
                            }`}
                            style={
                              payRateMode === mode
                                ? {
                                    background: 'var(--accent-soft)',
                                    color: 'var(--accent-text)',
                                  }
                                : undefined
                            }
                          >
                            {mode === 'USD_BCV'
                              ? 'USD BCV'
                              : mode === 'EUR_BCV'
                                ? 'EUR BCV'
                                : 'Manual'}
                          </button>
                        )
                      )}
                    </div>

                    {payRateMode === 'MANUAL' && (
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Escribe la tasa en Bs"
                        value={payManualRate}
                        onChange={(e) => {
                          setPayManualRate(e.target.value);
                          const debtAmt =
                            payTarget.kind === 'flexible'
                              ? Number(payAppliedDebtAmt)
                              : Number(payTarget.inst.amount);
                          setPayAmount(
                            computeAccountAmount(
                              payTarget.debt.currency,
                              debtAmt,
                              payAccount.currency,
                              'MANUAL',
                              e.target.value
                            )
                          );
                        }}
                        className="fintech-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                      />
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    {isLent
                      ? `Monto real recibido (${payAccount?.currency || 'USD'})`
                      : `Monto real debitado (${payAccount?.currency || 'USD'})`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="fintech-input w-full rounded-2xl px-4 py-3 text-xl font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Categoría
                  </label>
                  <select
                    value={payCategoryId}
                    onChange={(e) => setPayCategoryId(e.target.value)}
                    className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  >
                    {categoryList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 font-semibold py-3.5 rounded-2xl shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                >
                  {saving
                    ? 'Registrando...'
                    : isLent
                      ? 'Confirmar cobro'
                      : payTarget.kind === 'flexible'
                        ? 'Confirmar abono'
                        : 'Confirmar pago de cuota'}
                </button>
              </form>
            </div>
          </div>
        );
      })()}
    </section>
  );
}