import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { createClient } from '@supabase/supabase-js';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const productId = url.searchParams.get('productId');
    if (!productId) return NextResponse.json({ eligible: false }, { status: 400 });

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace('Bearer ', '') || null;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json({ eligible: false }, { status: 500 });
    }

    // Create RLS client using the user's token so queries are scoped to them
    if (!token) {
      return NextResponse.json({ eligible: false }, { status: 401 });
    }

    const rlsClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Option 1: check order_items directly (RLS should ensure only user's rows are visible)
    const { data: items, error } = await rlsClient
      .from('customer_profile.order_items')
      .select('id')
      .eq('product_id', productId)
      .limit(1);

    if (error) {
      console.error('eligibility query error', error);
      return NextResponse.json({ eligible: false }, { status: 500 });
    }

    const eligible = (items && items.length > 0) || false;
    return NextResponse.json({ eligible }, { status: 200 });
  } catch (err) {
    console.error('eligibility route error', err);
    return NextResponse.json({ eligible: false }, { status: 500 });
  }
}
