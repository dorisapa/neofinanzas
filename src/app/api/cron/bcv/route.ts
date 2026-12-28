import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';


type DolarApiResponse = {
  promedio: number;
  fechaActualizacion: string;
};

function getVenezuelaDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const [usdRes, eurRes] = await Promise.all([
      fetch('https://ve.dolarapi.com/v1/dolares/oficial', { cache: 'no-store' }),
      fetch('https://ve.dolarapi.com/v1/euros/oficial', { cache: 'no-store' }),
    ]);

    if (!usdRes.ok || !eurRes.ok) {
      throw new Error('Error consultando DolarApi Venezuela');
    }

    const usdData: DolarApiResponse = await usdRes.json();
    const eurData: DolarApiResponse = await eurRes.json();

    const usdRate = Number(usdData.promedio);
    const eurRate = Number(eurData.promedio);

    if (!usdRate || usdRate <= 0 || !eurRate || eurRate <= 0) {
      throw new Error('Tasas inválidas recibidas de la API');
    }

    const todayVE = getVenezuelaDate();

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const rows = [
      {
        rate_date: todayVE,
        currency_code: 'USD',
        source: 'BCV',
        rate: usdRate,
      },
      {
        rate_date: todayVE,
        currency_code: 'EUR',
        source: 'BCV',
        rate: eurRate,
      },
    ];

    const { error } = await supabaseAdmin
      .from('exchange_rates')
      .upsert(rows, { onConflict: 'rate_date,currency_code,source' });

    if (error) {
      throw new Error(
        `${error.message}${error.code ? ` [${error.code}]` : ''}${error.details ? ` - ${error.details}` : ''}`
      );
    }

    return NextResponse.json({
      ok: true,
      date: todayVE,
      rates: { USD_BCV: usdRate, EUR_BCV: eurRate },
    });
  } catch (err) {
    console.error('Error en /api/cron/bcv:', err);
    const message =
      err instanceof Error ? err.message : JSON.stringify(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}