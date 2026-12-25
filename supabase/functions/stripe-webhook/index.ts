// Stripe calls this when someone pays or is refunded. It checks the call really came from Stripe,
// then records it in the database, which is what unlocks a pack.
// Deploy with JWT checks off (Stripe has no Supabase login) and set the STRIPE_WEBHOOK_SECRET secret.
const MAX_AGE_SECS = 300;

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// https://docs.stripe.com/webhooks#verify-manually
async function fromStripe(body: string, header: string, secret: string) {
  const parts = header.split(',').map((p) => p.trim().split('='));
  const time = parts.find(([k]) => k === 't')?.[1] ?? '';
  if (!(Math.abs(Date.now() / 1000 - Number(time)) <= MAX_AGE_SECS)) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, enc.encode(time + '.' + body)));
  return parts.some(([k, v]) => k === 'v1' && sameText(v ?? '', want));
}

async function rpc(name: string, args: unknown): Promise<boolean> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const r = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(name + ' failed: ' + r.status + ' ' + await r.text());
  return r.json();
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('Not set up', { status: 500 });
  const body = await req.text();
  if (!await fromStripe(body, req.headers.get('stripe-signature') ?? '', secret)) return new Response('Bad signature', { status: 400 });

  const event = JSON.parse(body), it = event.data.object;
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      // A slow payment method completes checkout first and reports the money later.
      if (it.payment_status !== 'unpaid') {
        const ok = await rpc('crackr_paid', {
          session_id: it.id, ref: it.client_reference_id ?? '', payment_link: it.payment_link ?? '', payment_intent: it.payment_intent,
        });
        if (!ok) console.error('Payment matches no order: ' + it.id);
      }
    } else if (event.type === 'charge.refunded' && it.refunded) {
      await rpc('crackr_refunded', { payment_intent: it.payment_intent });
    }
  } catch (e) {
    // Anything but a 2xx makes Stripe try again later.
    console.error(e);
    return new Response('Could not record it', { status: 500 });
  }
  return new Response('ok');
});
