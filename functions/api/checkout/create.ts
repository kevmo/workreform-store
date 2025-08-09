export async function onRequestPost(context: any) {
  const { request, env } = context;
  
  try {
    const { items, customerEmail } = await request.json();
    
    // Get cart session from cookie
    const cookies = request.headers.get('Cookie') || '';
    const sessionId = cookies.match(/cart_session=([^;]+)/)?.[1];
    
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        'payment_method_types[0]': 'card',
        'mode': 'payment',
        'success_url': `${new URL(request.url).origin}/success?session_id={CHECKOUT_SESSION_ID}`,
        'cancel_url': `${new URL(request.url).origin}/cart`,
        'customer_email': customerEmail || '',
        'metadata[cart_session]': sessionId || '',
        ...items.flatMap((item: any, index: number) => ({
          [`line_items[${index}][price_data][currency]`]: 'usd',
          [`line_items[${index}][price_data][product_data][name]`]: item.name,
          [`line_items[${index}][price_data][product_data][description]`]: item.description || '',
          [`line_items[${index}][price_data][unit_amount]`]: Math.round(item.price * 100),
          [`line_items[${index}][quantity]`]: item.quantity,
        })),
      }),
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Stripe error: ${error}`);
    }
    
    const session = await response.json();
    
    return new Response(JSON.stringify({ sessionId: session.id, url: session.url }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Checkout error:', error);
    return new Response(JSON.stringify({ error: 'Failed to create checkout session' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}