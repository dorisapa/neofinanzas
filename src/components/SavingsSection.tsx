'use client';

import { useState } from 'react';
import {
  ArrowUpFromLine,
  ChevronDown,
  ChevronUp,
  PiggyBank,
  Share2,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type {
  Account,
  Category,
  Currency,
  SavingsGoal,
  SavingsGoalContribution,
  SavingsGoalMember,
} from '@/types/finance';

interface SavingsSectionProps {
  savings: SavingsGoal[];
  members: SavingsGoalMember[];
  contributions: SavingsGoalContribution[];
  accounts: Account[];
  categories: Category[];
  usdBcv: number;
  eurBcv: number;
  currentUserId: string;
  currentUserEmail: string;
  todayVE: string;
  hideBalances: boolean;
  fmt: (amount: number, currency: Currency) => string;
  toUsd: (amount: number, currency: Currency) => number;
  onRefresh: () => Promise<void>;
}

type WithdrawMode = 'release' | 'expense';

export default function SavingsSection({
  savings,
  members,
  contributions,
  accounts,
  categories,
  usdBcv,
  eurBcv,
  currentUserId,
  currentUserEmail,
  todayVE,
  hideBalances,
  fmt,
  toUsd,
  onRefresh,
}: SavingsSectionProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [sharingGoal, setSharingGoal] = useState<SavingsGoal | null>(null);
  const [withdrawingGoal, setWithdrawingGoal] = useState<SavingsGoal | null>(
    null
  );

  // Nuevo fondo
  const [goalName, setGoalName] = useState('');
  const [goalCurrency, setGoalCurrency] = useState<Currency>('USD');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalInitial, setGoalInitial] = useState('0');

  // Compartir fondo
  const [inviteEmail, setInviteEmail] = useState('');
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState<string | null>(null);

  // Retirar / usar fondo
  const [withdrawMode, setWithdrawMode] = useState<WithdrawMode>('release');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawDate, setWithdrawDate] = useState(todayVE);
  const [withdrawNotes, setWithdrawNotes] = useState('');
  const [withdrawAccountId, setWithdrawAccountId] = useState('');
  const [withdrawCategoryId, setWithdrawCategoryId] = useState('');
  const [withdrawAccAmount, setWithdrawAccAmount] = useState('');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const mask = (text: string) => (hideBalances ? '•••••' : text);
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  function estimateAccountAmount(
    amountInGoal: number,
    goalCurrency: Currency,
    accCurrency: Currency
  ): number {
    if (goalCurrency === accCurrency) return amountInGoal;
    const inUsd = toUsd(amountInGoal, goalCurrency);
    if (accCurrency === 'USD' || accCurrency === 'USDT') return inUsd;
    if (accCurrency === 'VES') {
      return usdBcv > 0 ? inUsd * usdBcv : amountInGoal;
    }
    if (accCurrency === 'EUR') {
      return usdBcv > 0 && eurBcv > 0 ? inUsd * (usdBcv / eurBcv) : inUsd;
    }
    return amountInGoal;
  }

  function openWithdrawModal(goal: SavingsGoal) {
    const preferredAcc =
      accounts.find((a) => a.currency === goal.currency) || accounts[0];
    setWithdrawingGoal(goal);
    setWithdrawMode('release');
    setWithdrawAmount('');
    setWithdrawDate(todayVE);
    setWithdrawNotes('');
    setWithdrawAccountId(preferredAcc?.id || '');
    setWithdrawCategoryId(expenseCategories[0]?.id || '');
    setWithdrawAccAmount('');
    setWithdrawError(null);
  }

  function handleWithdrawAmountChange(val: string) {
    setWithdrawAmount(val);
    setWithdrawError(null);
    if (!withdrawingGoal) return;
    const acc = accounts.find((a) => a.id === withdrawAccountId);
    const num = Number(val);
    if (acc && num > 0 && acc.currency !== withdrawingGoal.currency) {
      setWithdrawAccAmount(
        estimateAccountAmount(num, withdrawingGoal.currency, acc.currency).toFixed(
          2
        )
      );
    } else if (!val) {
      setWithdrawAccAmount('');
    }
  }

  function handleWithdrawAccountChange(nextAccId: string) {
    setWithdrawAccountId(nextAccId);
    if (!withdrawingGoal) return;
    const acc = accounts.find((a) => a.id === nextAccId);
    const num = Number(withdrawAmount);
    if (acc && num > 0 && acc.currency !== withdrawingGoal.currency) {
      setWithdrawAccAmount(
        estimateAccountAmount(num, withdrawingGoal.currency, acc.currency).toFixed(
          2
        )
      );
    } else {
      setWithdrawAccAmount('');
    }
  }

  async function handleWithdrawGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!withdrawingGoal) return;

    const amountNum = Number(withdrawAmount);
    if (!amountNum || amountNum <= 0) return;

    if (amountNum > Number(withdrawingGoal.current_amount)) {
      setWithdrawError('El monto supera lo disponible en este fondo.');
      return;
    }

    setSaving(true);
    setWithdrawError(null);

    let createdTxId: string | null = null;

    if (withdrawMode === 'expense') {
      const acc = accounts.find((a) => a.id === withdrawAccountId);
      if (!acc) {
        setWithdrawError('Selecciona una cuenta para descontar el gasto.');
        setSaving(false);
        return;
      }

      const accAmountNum =
        acc.currency === withdrawingGoal.currency
          ? amountNum
          : Number(withdrawAccAmount);

      if (!accAmountNum || accAmountNum <= 0) {
        setWithdrawError('Indica el monto exacto descontado de la cuenta.');
        setSaving(false);
        return;
      }

      const currency = acc.currency;
      const usedRate =
        currency === 'VES'
          ? withdrawingGoal.currency === 'USD' ||
            withdrawingGoal.currency === 'USDT'
            ? Number((accAmountNum / amountNum).toFixed(4))
            : usdBcv || 1
          : 1;
      const rateSource =
        currency === 'VES'
          ? Math.abs(usedRate - usdBcv) < 0.01
            ? 'USD_BCV'
            : 'MANUAL'
          : currency;
      const amountUsd =
        currency === 'VES'
          ? usdBcv > 0
            ? Number((accAmountNum / usdBcv).toFixed(2))
            : 0
          : Number(toUsd(accAmountNum, currency).toFixed(2));

      const txNote = withdrawNotes.trim()
        ? `${withdrawNotes.trim()} (Fondo: ${withdrawingGoal.name})`
        : `Uso de fondo: ${withdrawingGoal.name}`;

      const { data: createdTx, error: txError } = await supabase
        .from('transactions')
        .insert({
          tx_date: withdrawDate,
          type: 'expense',
          account_id: acc.id,
          amount: accAmountNum,
          currency,
          exchange_rate: usedRate,
          rate_source: rateSource,
          amount_usd: amountUsd,
          destination_account_id: null,
          destination_amount: null,
          category_id: withdrawCategoryId || null,
          savings_goal_id: withdrawingGoal.id,
          notes: txNote,
        })
        .select('id')
        .single();

      if (txError || !createdTx) {
        setWithdrawError('No se pudo registrar el gasto en la cuenta.');
        setSaving(false);
        return;
      }
      createdTxId = createdTx.id;
    }

    const { error: contribError } = await supabase
      .from('savings_goal_contributions')
      .insert({
        goal_id: withdrawingGoal.id,
        user_email: currentUserEmail || 'Usuario',
        amount: amountNum,
        type: 'withdrawal',
        tx_date: withdrawDate,
        transaction_id: createdTxId,
        notes:
          withdrawNotes.trim() ||
          (withdrawMode === 'expense'
            ? 'Gasto desde fondo'
            : 'Retiro a disponible'),
      });

    if (contribError) {
      if (createdTxId) {
        await supabase.from('transactions').delete().eq('id', createdTxId);
      }
      setWithdrawError('No se pudo registrar el retiro en el fondo.');
      setSaving(false);
      return;
    }

    setWithdrawingGoal(null);
    setSaving(false);
    await onRefresh();
  }

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalName.trim() || Number(goalTarget) <= 0) return;

    setSaving(true);
    const initialNum = Math.max(0, Number(goalInitial || 0));

    const { data: created, error } = await supabase
    .from('savings_goals')
    .insert({
      user_id: currentUserId || undefined,
      name: goalName.trim(),
      currency: goalCurrency,
      target_amount: Number(goalTarget),
      current_amount: 0,
      is_archived: false,
    })
    .select('id')
    .single();

  if (error) {
    alert(`No se pudo crear el fondo: ${error.message}`);
    setSaving(false);
    return;
  }

    if (!error && created && initialNum > 0) {
      await supabase.from('savings_goal_contributions').insert({
        goal_id: created.id,
        user_email: currentUserEmail || 'Propietario',
        amount: initialNum,
        type: 'deposit',
        tx_date: todayVE,
        notes: 'Monto inicial',
      });
    }

    setGoalName('');
    setGoalTarget('');
    setGoalInitial('0');
    setShowGoalModal(false);
    setSaving(false);
    await onRefresh();
  }

  async function handleShareGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!sharingGoal || !inviteEmail.trim()) return;

    setSaving(true);
    setShareError(null);
    setShareSuccess(null);

    const { error } = await supabase.rpc('share_savings_goal', {
      p_goal_id: sharingGoal.id,
      p_email: inviteEmail.trim(),
    });

    if (error) {
      setShareError(error.message);
    } else {
      setShareSuccess(`Fondo compartido con ${inviteEmail.trim()}.`);
      setInviteEmail('');
      await onRefresh();
    }
    setSaving(false);
  }

  async function handleRemoveMember(member: SavingsGoalMember) {
    const isSelf = member.user_id === currentUserId;
    const msg = isSelf
      ? '¿Salir de este fondo compartido?'
      : `¿Quitar a ${member.user_email} de este fondo?`;
    if (!confirm(msg)) return;

    await supabase.from('savings_goal_members').delete().eq('id', member.id);
    await onRefresh();
  }

  async function handleDeleteGoal(goal: SavingsGoal) {
    if (!confirm(`¿Eliminar el fondo "${goal.name}"?`)) return;
    await supabase.from('savings_goals').delete().eq('id', goal.id);
    await onRefresh();
  }

  const selectedWithdrawAcc = accounts.find((a) => a.id === withdrawAccountId);

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-tight">Fondos de Ahorro</h2>
        <button
          onClick={() => setShowGoalModal(true)}
          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold transition"
          style={{
            background: 'var(--accent-soft)',
            color: 'var(--accent-text)',
          }}
        >
          + Nuevo fondo
        </button>
      </div>

      {savings.length === 0 ? (
        <div className="fintech-card rounded-3xl p-8 text-center">
          <p className="text-xs text-[var(--muted)]">
            Crea tu primer fondo (ej: Fondo de Emergencia o Viaje) y compártelo
            si deseas ahorrar en conjunto.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {savings.map((g) => {
            const isOwner = g.user_id === currentUserId;
            const goalMembers = members.filter((m) => m.goal_id === g.id);
            const isShared = goalMembers.length > 1 || !isOwner;
            const goalContribs = contributions.filter((c) => c.goal_id === g.id);

            // Total aportado por cada persona
            const byUser: Record<string, { label: string; total: number }> = {};
            for (const c of goalContribs) {
              const delta =
                c.type === 'deposit' ? Number(c.amount) : -Number(c.amount);
              if (!byUser[c.user_id]) {
                byUser[c.user_id] = {
                  label:
                    c.user_id === currentUserId
                      ? 'Tú'
                      : c.user_email.split('@')[0],
                  total: 0,
                };
              }
              byUser[c.user_id].total += delta;
            }
            const participantSummary = Object.entries(byUser);

            const pct = Math.min(
              100,
              Math.round(
                (Number(g.current_amount) / Number(g.target_amount)) * 100
              )
            );
            const isOpen = expandedId === g.id;

            return (
              <div
                key={g.id}
                className="fintech-card rounded-3xl overflow-hidden transition"
              >
                <div
                  onClick={() => setExpandedId(isOpen ? null : g.id)}
                  className="p-4 space-y-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                        style={{
                          background: isShared
                            ? 'var(--sky-soft)'
                            : 'var(--accent-soft)',
                          color: isShared
                            ? 'var(--sky-text)'
                            : 'var(--accent-text)',
                        }}
                      >
                        {isShared ? (
                          <Users className="w-4 h-4" />
                        ) : (
                          <PiggyBank className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold truncate">{g.name}</p>
                          {isShared && (
                            <span
                              className="px-2 py-0.5 rounded-lg text-[10px] font-semibold shrink-0"
                              style={{
                                background: 'var(--sky-soft)',
                                color: 'var(--sky-text)',
                              }}
                            >
                              En conjunto
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums"
                        style={{
                          background: 'var(--accent-soft)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        {pct}%
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--subtle)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--subtle)]" />
                      )}
                    </div>
                  </div>

                  <div
                    className="w-full h-2.5 rounded-full overflow-hidden"
                    style={{ background: 'var(--surface-2)' }}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isShared
                          ? 'bg-gradient-to-r from-sky-400 to-emerald-400'
                          : 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                    <span className="font-semibold text-[var(--fg)]">
                      {mask(fmt(g.current_amount, g.currency))}
                    </span>
                    <span>Meta: {mask(fmt(g.target_amount, g.currency))}</span>
                  </div>

                  {/* Desglose rápido por persona si es compartido */}
                  {isShared && participantSummary.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {participantSummary.map(([uid, info]) => (
                        <span
                          key={uid}
                          className="px-2.5 py-1 rounded-xl text-[11px] tabular-nums border border-[var(--border)]"
                          style={{ background: 'var(--surface-2)' }}
                        >
                          <span className="text-[var(--muted)]">
                            {info.label}:{' '}
                          </span>
                          <strong className="font-semibold">
                            {mask(fmt(Math.max(0, info.total), g.currency))}
                          </strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Panel desplegable: retirar, compartir, miembros e historial */}
                {isOpen && (
                  <div
                    className="border-t border-[var(--border)] px-4 py-3.5 space-y-3"
                    style={{ background: 'var(--surface-2)' }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => openWithdrawModal(g)}
                          disabled={Number(g.current_amount) <= 0}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition disabled:opacity-40"
                          style={{
                            background: 'var(--amber-soft)',
                            color: 'var(--amber-text)',
                          }}
                        >
                          <ArrowUpFromLine className="w-3.5 h-3.5" />
                          Retirar / Usar
                        </button>

                        {isOwner && (
                          <button
                            onClick={() => {
                              setSharingGoal(g);
                              setInviteEmail('');
                              setShareError(null);
                              setShareSuccess(null);
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition"
                            style={{
                              background: 'var(--sky-soft)',
                              color: 'var(--sky-text)',
                            }}
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            Compartir
                          </button>
                        )}
                      </div>

                      {isOwner ? (
                        <button
                          onClick={() => handleDeleteGoal(g)}
                          className="text-[var(--subtle)] hover:text-rose-400 flex items-center gap-1 text-[11px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Eliminar
                        </button>
                      ) : (
                        (() => {
                          const myRow = goalMembers.find(
                            (m) => m.user_id === currentUserId
                          );
                          return myRow ? (
                            <button
                              onClick={() => handleRemoveMember(myRow)}
                              className="text-[var(--subtle)] hover:text-rose-400 flex items-center gap-1 text-[11px]"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              Salir
                            </button>
                          ) : null;
                        })()
                      )}
                    </div>

                    {/* Participantes */}
                    {goalMembers.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-[var(--muted)]">
                          Participantes
                        </p>
                        {goalMembers.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between bg-[var(--surface-solid)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs"
                          >
                            <span className="truncate">
                              {m.user_id === currentUserId
                                ? `${m.user_email} (Tú)`
                                : m.user_email}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] text-[var(--subtle)] uppercase">
                                {m.role === 'owner' ? 'Creador' : 'Miembro'}
                              </span>
                              {isOwner && m.role !== 'owner' && (
                                <button
                                  onClick={() => handleRemoveMember(m)}
                                  className="text-[var(--subtle)] hover:text-rose-400"
                                  aria-label="Quitar miembro"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Últimos movimientos */}
                    {goalContribs.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-[var(--muted)]">
                          Últimos movimientos
                        </p>
                        {goalContribs.slice(0, 6).map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between bg-[var(--surface-solid)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium truncate">
                                {c.user_id === currentUserId
                                  ? 'Tú'
                                  : c.user_email.split('@')[0]}
                                {c.notes ? ` • ${c.notes}` : ''}
                              </p>
                              <p className="text-[10px] text-[var(--muted)]">
                                {c.tx_date}
                              </p>
                            </div>
                            <span
                              className="font-semibold tabular-nums shrink-0 ml-2"
                              style={{
                                color:
                                  c.type === 'deposit'
                                    ? 'var(--accent-text)'
                                    : 'var(--rose-text)',
                              }}
                            >
                              {c.type === 'deposit' ? '+' : '-'}
                              {mask(fmt(c.amount, g.currency))}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: RETIRAR / USAR FONDO */}
      {withdrawingGoal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-[var(--surface-solid)] border-t sm:border border-[var(--border)] rounded-t-[32px] sm:rounded-[32px] p-5 pb-7 max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold">Usar fondo</h3>
                <p className="text-xs text-[var(--muted)]">
                  {withdrawingGoal.name} • Disponible:{' '}
                  {mask(
                    fmt(withdrawingGoal.current_amount, withdrawingGoal.currency)
                  )}
                </p>
              </div>
              <button
                onClick={() => setWithdrawingGoal(null)}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleWithdrawGoal} className="space-y-3.5">
              {/* Modo de retiro */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-2xl border border-[var(--border)]"
                style={{ background: 'var(--surface-input)' }}
              >
                <button
                  type="button"
                  onClick={() => setWithdrawMode('release')}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold transition ${
                    withdrawMode === 'release'
                      ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-zinc-950 shadow-sm'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  Liberar al disponible
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawMode('expense')}
                  disabled={accounts.length === 0}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold transition disabled:opacity-40 ${
                    withdrawMode === 'expense'
                      ? 'bg-gradient-to-r from-rose-400 to-amber-400 text-zinc-950 shadow-sm'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  Pagar gasto ahora
                </button>
              </div>

              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                {withdrawMode === 'release'
                  ? 'Baja el saldo del fondo y libera ese monto en tu disponible para gastar (sin modificar tus cuentas).'
                  : 'Baja el saldo del fondo y descuenta el gasto de tu cuenta al mismo tiempo, manteniendo intacto tu disponible del mes.'}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Monto ({withdrawingGoal.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={withdrawAmount}
                    onChange={(e) => handleWithdrawAmountChange(e.target.value)}
                    placeholder="0.00"
                    className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-base font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={withdrawDate}
                    onChange={(e) => setWithdrawDate(e.target.value)}
                    className="fintech-input w-full rounded-2xl px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              {withdrawMode === 'expense' && (
                <div
                  className="border border-[var(--border)] rounded-2xl p-3.5 space-y-3"
                  style={{ background: 'var(--surface-2)' }}
                >
                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      Cuenta con la que pagaste
                    </label>
                    <select
                      value={withdrawAccountId}
                      onChange={(e) =>
                        handleWithdrawAccountChange(e.target.value)
                      }
                      required
                      className="fintech-input w-full rounded-xl px-3 py-2 text-sm"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedWithdrawAcc &&
                    selectedWithdrawAcc.currency !==
                      withdrawingGoal.currency && (
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                          Monto descontado en {selectedWithdrawAcc.currency}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={withdrawAccAmount}
                          onChange={(e) => setWithdrawAccAmount(e.target.value)}
                          placeholder="0.00"
                          className="fintech-input w-full rounded-xl px-3 py-2 text-sm font-semibold tabular-nums"
                        />
                      </div>
                    )}

                  <div>
                    <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                      Categoría del gasto
                    </label>
                    <select
                      value={withdrawCategoryId}
                      onChange={(e) => setWithdrawCategoryId(e.target.value)}
                      className="fintech-input w-full rounded-xl px-3 py-2 text-sm"
                    >
                      {expenseCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                  Motivo (ej: Emergencia médica, Caucho)
                </label>
                <input
                  type="text"
                  required
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="¿Para qué usaste este dinero?"
                  className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {withdrawError && (
                <p
                  className="text-xs rounded-xl px-3 py-2"
                  style={{
                    background: 'var(--rose-soft)',
                    color: 'var(--rose-text)',
                  }}
                >
                  {withdrawError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-gradient-to-r from-amber-400 to-orange-400 text-zinc-950 font-semibold py-3.5 rounded-2xl shadow-lg shadow-amber-500/20 disabled:opacity-50"
              >
                {saving
                  ? 'Registrando...'
                  : withdrawMode === 'expense'
                    ? 'Retirar y registrar gasto'
                    : 'Confirmar retiro del fondo'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NUEVO FONDO */}
      {showGoalModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[var(--surface-solid)] border border-[var(--border)] rounded-[28px] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Nuevo fondo de ahorro</h3>
              <button
                onClick={() => setShowGoalModal(false)}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateGoal} className="space-y-3.5">
              <input
                type="text"
                required
                placeholder="Ej: Fondo de Emergencia, Viaje..."
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              />
              <select
                value={goalCurrency}
                onChange={(e) => setGoalCurrency(e.target.value as Currency)}
                className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="USDT">USDT</option>
                <option value="VES">Bolívares (Bs)</option>
              </select>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Meta objetivo (ej: 1000)"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm tabular-nums"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Monto ya ahorrado por ti (opcional)"
                value={goalInitial}
                onChange={(e) => setGoalInitial(e.target.value)}
                className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm tabular-nums"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full bg-gradient-to-r from-emerald-400 to-teal-400 text-zinc-950 font-semibold py-3 rounded-2xl disabled:opacity-50"
              >
                {saving ? 'Creando...' : 'Crear fondo'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COMPARTIR FONDO POR CORREO */}
      {sharingGoal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[var(--surface-solid)] border border-[var(--border)] rounded-[28px] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold">Compartir fondo</h3>
                <p className="text-xs text-[var(--muted)]">
                  {sharingGoal.name}
                </p>
              </div>
              <button
                onClick={() => setSharingGoal(null)}
                className="p-1.5 rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[var(--muted)] mb-4">
              Escribe el correo con el que la otra persona inicia sesión. Solo
              verá este fondo y sus aportes, nunca tus cuentas ni gastos.
            </p>

            <form onSubmit={handleShareGoal} className="space-y-3">
              <input
                type="email"
                required
                placeholder="correo@ejemplo.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="fintech-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              />

              {shareError && (
                <p
                  className="text-xs rounded-xl px-3 py-2"
                  style={{
                    background: 'var(--rose-soft)',
                    color: 'var(--rose-text)',
                  }}
                >
                  {shareError}
                </p>
              )}

              {shareSuccess && (
                <p
                  className="text-xs rounded-xl px-3 py-2"
                  style={{
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {shareSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-gradient-to-r from-sky-400 to-emerald-400 text-zinc-950 font-semibold py-3 rounded-2xl disabled:opacity-50"
              >
                {saving ? 'Compartiendo...' : 'Dar acceso al fondo'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}