import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { orderId } = body || {};
    if (!orderId) return NextResponse.json({ error: 'Missing orderId' }, { status: 400 });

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

    // If service role available, use it to perform update but enforce ownership by reading user id first
    const userResp = await rlsClient.auth.getUser();
    const user = userResp.data?.user;
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // If service role key exists use server client to update where profile_id = user.id
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const server = createServerClient().schema('customer_profile');
      const { data, error } = await server
        .from('orders')
        .update({ status: 'cancelled' })
        .match({ id: orderId, profile_id: user.id })
        .select()
        .single();

      if (error) {
        console.error('order cancel error (server)', error);
        return NextResponse.json({ error: 'Could not cancel order' }, { status: 500 });
      }
      return NextResponse.json({ order: data }, { status: 200 });
    }

    // Otherwise perform update as the user (RLS should allow if policy exists)
    const { data, error } = await rlsClient
      .from('customer_profile.orders')
      .update({ status: 'cancelled' })
      .eq('id', orderId)
      .select()
      .single();

    if (error) {
      console.error('order cancel error', error);
      return NextResponse.json({ error: 'Could not cancel order' }, { status: 500 });
    }

    return NextResponse.json({ order: data }, { status: 200 });
  } catch (err) {
    console.error('orders cancel route error', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
