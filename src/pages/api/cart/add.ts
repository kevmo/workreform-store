import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime;
  const env = runtime.env;
  
  try {
    // Get or create cart ID
    const cookies = request.headers.get('cookie') || '';
    let cartId = cookies.match(/cartId=([^;]+)/)?.[1] || crypto.randomUUID();
    
    // Get cart Durable Object
    const cartObj = env.CART.get(env.CART.idFromName(cartId));
    
    // Forward the request to the Durable Object
    const body = await request.json();
    const cartResponse = await cartObj.fetch(
      new Request('https://cart/add', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    );
    
    const cart = await cartResponse.json();
    
    return new Response(JSON.stringify(cart), {
      headers: { 
        'Content-Type': 'application/json',
        'Set-Cookie': `cartId=${cartId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
      },
    });
  } catch (error) {
    console.error('Add to cart error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to add item to cart' 
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};