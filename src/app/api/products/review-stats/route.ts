import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const idsParam = url.searchParams.get('ids') || '';
    const ids = idsParam.split(',').map((s) => s.trim()).filter(Boolean);

    if (ids.length === 0) {
      return NextResponse.json({}, { status: 200 });
    }

    const supabase = createServerClient();

    const { data, error } = await supabase
      .from('customer_profile.reviews')
      .select('product_id, rating');

    if (error) {
      console.error('review-stats fetch error', error);
      return NextResponse.json({}, { status: 500 });
    }

    const filtered = (data || []).filter((r: any) => ids.includes(r.product_id));
    const map: Record<string, { count: number; average: number }> = {};
    const temp: Record<string, { sum: number; count: number }> = {};
    for (const r of filtered) {
      const id = r.product_id;
      if (!temp[id]) temp[id] = { sum: r.rating || 0, count: 0 };
      temp[id].sum += r.rating || 0;
      temp[id].count += 1;
    }
    for (const id of Object.keys(temp)) {
      const { sum, count } = temp[id];
      map[id] = { count, average: Math.round((sum / count) * 10) / 10 };
    }

    return NextResponse.json(map, { status: 200 });
  } catch (err) {
    console.error('review-stats route error', err);
    return NextResponse.json({}, { status: 500 });
  }
}
