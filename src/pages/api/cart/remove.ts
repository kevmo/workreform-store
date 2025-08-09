import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime;
  const env = runtime.env;
  
  try {
    // Get cart ID from cookie
    const cookies = request.headers.get('cookie') || '';
    const cartId = cookies.match(/cartId=([^;]+)/)?.[1];
    
    if (!cartId) {
      return new Response(JSON.stringify({ 
        error: 'No cart found' 
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    // Get cart Durable Object
    const cartObj = env.CART.get(env.CART.idFromName(cartId));
    
    // Forward the request to the Durable Object
    const body = await request.json();
    const cartResponse = await cartObj.fetch(
      new Request('https://cart/remove', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    );
    
    const cart = await cartResponse.json();
    
    return new Response(JSON.stringify(cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Remove from cart error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to remove item from cart' 
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};