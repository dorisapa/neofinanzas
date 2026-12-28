'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Theme = 'dark' | 'light';

export default function LoginView() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    const saved = localStorage.getItem('finanzas-theme');
    const initial: Theme = saved === 'light' ? 'light' : 'dark';
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem('finanzas-theme', next);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (authError) {
      setError('Correo o contraseña incorrectos.');
    }
    setLoading(false);
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-5 relative">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Cambiar tema"
        style={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
        className="fintech-card absolute right-5 p-2.5 rounded-2xl text-[var(--muted)] hover:text-[var(--fg)] transition"
      >
        {theme === 'dark' ? (
          <Sun className="w-4 h-4" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <div className="w-full max-w-sm fintech-card rounded-[30px] p-7">
        <div className="flex flex-col items-center mb-7">
          <Image
            src="/logo.png"
            alt="NeoFinanzas"
            width={64}
            height={64}
            className="w-16 h-16 mb-4 rounded-2xl object-cover border border-white/10 shadow-xl shadow-emerald-500/20"
            priority
          />
          <h1 className="text-xl font-bold tracking-tight">NeoFinanzas</h1>
          <p className="text-xs text-[var(--muted)] mt-1">
            Control privado multimoneda
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              className="fintech-input w-full rounded-2xl px-4 py-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
              Contraseña
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="fintech-input w-full rounded-2xl px-4 py-3 text-sm"
            />
          </div>

          {error && (
            <p
              className="text-xs rounded-2xl px-3.5 py-2.5 border border-rose-500/20"
              style={{
                background: 'var(--rose-soft)',
                color: 'var(--rose-text)',
              }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-emerald-400 to-teal-400 hover:brightness-105 active:scale-[0.99] text-zinc-950 font-semibold py-3.5 rounded-2xl shadow-lg shadow-emerald-500/20 transition disabled:opacity-50"
          >
            {loading ? 'Entrando...' : 'Iniciar sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}