export async function onRequest(context: any) {
  const { request, env, params } = context;
  const action = params.action;
  
  // Get or create session ID from cookie
  const cookies = request.headers.get('Cookie') || '';
  let sessionId = cookies.match(/cart_session=([^;]+)/)?.[1];
  
  // Only create new sessions for 'add' action
  if (!sessionId && action === 'add') {
    sessionId = crypto.randomUUID();
  } else if (!sessionId) {
    return new Response(JSON.stringify({ error: 'No cart session' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  
  // Get the Durable Object instance
  const id = env.CART.idFromName(sessionId);
  const cartObj = env.CART.get(id);
  
  // Forward request to Durable Object
  const cartUrl = new URL(request.url);
  cartUrl.pathname = `/${action}`;
  const cartRequest = new Request(cartUrl, {
    method: request.method,
    headers: request.headers,
    body: request.body,
  });
  
  const response = await cartObj.fetch(cartRequest);
  const responseData = await response.text();
  
  // Set session cookie on successful responses
  const headers = new Headers(response.headers);
  if (response.ok && action === 'add') {
    headers.set('Set-Cookie', `cart_session=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800`); // 30 min cookie
  }
  
  return new Response(responseData, {
    status: response.status,
    headers,
  });
}