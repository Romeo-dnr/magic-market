// functions/create-checkout.js — Cloudflare Pages Function
// Variables d'environnement à configurer sur Cloudflare :
//   STRIPE_SECRET_KEY = sk_live_...

const PRODUCTS = {
  standard: 'prod_Ul1N8F0etPcDJM',
  ultimate: 'prod_Ul1Shl0IXXoU02',
};

const NAMES = {
  standard: 'GTA VI – Standard Edition',
  premium:  'GTA VI – Ultimate Edition',
};

const CORS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

export async function onRequestOptions() {
  return new Response(null, {
    headers: { 'Access-Control-Allow-Origin': '*',
               'Access-Control-Allow-Methods': 'POST, OPTIONS',
               'Access-Control-Allow-Headers': 'Content-Type' }
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const { edition, platform, email, name } = await request.json();
    const productId = PRODUCTS[edition];
    if (!productId) return new Response(JSON.stringify({ error: 'Édition invalide' }), { status: 400, headers: CORS });

    const baseUrl = new URL(request.url).origin;
    const productLabel = NAMES[edition] + ' – ' + (platform === 'xbox' ? 'Xbox Series X' : 'PlayStation 5');

    // Récupérer le Price ID depuis le Product ID
    const pricesRes = await fetch(
      `https://api.stripe.com/v1/prices?product=${productId}&active=true&limit=1`,
      { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } }
    );
    const pricesData = await pricesRes.json();
    if (!pricesData.data || pricesData.data.length === 0) {
      return new Response(JSON.stringify({ error: 'Aucun prix trouvé pour ce produit dans Stripe' }), { status: 400, headers: CORS });
    }
    const priceId = pricesData.data[0].id;

    // Créer la session Checkout
    const params = new URLSearchParams({
      'payment_method_types[]': 'card',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      'mode': 'payment',
      'customer_email': email,
      'metadata[name]': name,
      'metadata[platform]': platform,
      'metadata[edition]': edition,
      'payment_intent_data[receipt_email]': email,
      'payment_intent_data[metadata][customer_name]': name,
      'payment_intent_data[metadata][product]': productLabel,
      'success_url': `${baseUrl}/success.html?session_id={CHECKOUT_SESSION_ID}&product=${encodeURIComponent(productLabel)}&email=${encodeURIComponent(email)}`,
      'cancel_url': `${baseUrl}/checkout.html?edition=${edition}&platform=${platform}`,
    });

    const sessionRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const session = await sessionRes.json();
    if (session.error) return new Response(JSON.stringify({ error: session.error.message }), { status: 400, headers: CORS });

    return new Response(JSON.stringify({ sessionId: session.id }), { status: 200, headers: CORS });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: CORS });
  }
}
