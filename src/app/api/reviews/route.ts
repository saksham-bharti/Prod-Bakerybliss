import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { productId, rating, comment } = body || {};
    if (!productId || typeof rating !== 'number') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace('Bearer ', '') || null;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json({ error: 'Missing supabase config' }, { status: 500 });
    }

    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rlsClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // get user
    const { data: userData } = await rlsClient.auth.getUser();
    const user = userData?.user;
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // verify eligibility by checking order_items
    const { data: items, error: itemsError } = await rlsClient
      .from('customer_profile.order_items')
      .select('id')
      .eq('product_id', productId)
      .limit(1);

    if (itemsError) {
      console.error('review eligibility check error', itemsError);
      return NextResponse.json({ error: 'Could not verify eligibility' }, { status: 500 });
    }

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'User has not ordered this product' }, { status: 403 });
    }

    // Insert review (as the authenticated user)
    const { data: inserted, error: insertError } = await rlsClient
      .from('customer_profile.reviews')
      .insert({ product_id: productId, rating, comment, helpful: 0 })
      .select()
      .single();

    if (insertError) {
      console.error('insert review error', insertError);
      return NextResponse.json({ error: 'Could not create review' }, { status: 500 });
    }

    return NextResponse.json({ review: inserted }, { status: 201 });
  } catch (err) {
    console.error('reviews POST error', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
