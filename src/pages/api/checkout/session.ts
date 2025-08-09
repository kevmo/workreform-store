import type { APIRoute } from 'astro';
import Stripe from 'stripe';

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime;
  const env = runtime.env;
  
  try {
    const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
      apiVersion: '2024-12-18.acacia',
    });

    // Get cart ID from cookie or create new one
    const cookies = request.headers.get('cookie') || '';
    let cartId = cookies.match(/cartId=([^;]+)/)?.[1] || crypto.randomUUID();
    
    // Get cart from Durable Object
    const cartObj = env.CART.get(env.CART.idFromName(cartId));
    const cartResponse = await cartObj.fetch(new Request('https://cart/get'));
    
    if (!cartResponse.ok) {
      return new Response(JSON.stringify({ error: 'Failed to fetch cart' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    const cart = await cartResponse.json();

    if (!cart.items || cart.items.length === 0) {
      return new Response(JSON.stringify({ error: 'Cart is empty' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Create line items for Stripe
    const lineItems = cart.items.map((item: any) => ({
      price_data: {
        currency: 'usd',
        product_data: {
          name: item.name,
          description: item.description,
          images: item.image ? [item.image] : [],
        },
        unit_amount: Math.round(item.price * 100), // Convert to cents
      },
      quantity: item.quantity,
    }));

    const origin = new URL(request.url).origin;

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: lineItems,
      mode: 'payment',
      success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/cart`,
      metadata: {
        cartId: cartId,
      },
    });

    // Clear cart after successful checkout creation
    await cartObj.fetch(new Request('https://cart/clear', { method: 'POST' }));

    return new Response(JSON.stringify({ 
      sessionId: session.id,
      url: session.url,
    }), {
      headers: { 
        'Content-Type': 'application/json',
        'Set-Cookie': `cartId=${cartId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
      },
    });
  } catch (error) {
    console.error('Checkout error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to create checkout session',
      details: error instanceof Error ? error.message : 'Unknown error'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};