import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime;
  const env = runtime.env;
  
  try {
    // Get cart ID from cookie
    const cookies = request.headers.get('cookie') || '';
    const cartId = cookies.match(/cartId=([^;]+)/)?.[1];
    
    if (!cartId) {
      return new Response(JSON.stringify({ 
        items: [], 
        total: 0 
      }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    // Get cart Durable Object
    const cartObj = env.CART.get(env.CART.idFromName(cartId));
    
    // Get cart contents
    const cartResponse = await cartObj.fetch(new Request('https://cart/get'));
    const cart = await cartResponse.json();
    
    return new Response(JSON.stringify(cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Get cart error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to fetch cart' 
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};