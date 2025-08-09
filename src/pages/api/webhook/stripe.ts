import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import type { OrderMessage } from '../../../queue-consumer';

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime;
  const env = runtime.env;
  
  const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
    apiVersion: '2024-12-18.acacia',
  });

  const sig = request.headers.get('stripe-signature');
  
  if (!sig) {
    return new Response('No signature', { status: 400 });
  }

  let event: Stripe.Event;

  try {
    const body = await request.text();
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return new Response(`Webhook Error: ${err instanceof Error ? err.message : 'Unknown error'}`, { 
      status: 400 
    });
  }

  // Handle the event
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        
        // Extract line items if available
        let items: any[] = [];
        if (session.line_items) {
          items = session.line_items.data.map(item => ({
            description: item.description,
            quantity: item.quantity || 1,
            amount: item.amount_total || 0,
          }));
        }
        
        // Send to queue for async processing
        const orderMessage: OrderMessage = {
          type: 'checkout.completed',
          sessionId: session.id,
          customerId: session.customer as string | undefined,
          customerEmail: session.customer_email || undefined,
          amountTotal: session.amount_total || 0,
          currency: session.currency || 'usd',
          items: items,
          metadata: session.metadata || {},
          timestamp: new Date().toISOString(),
        };
        
        await env.ORDER_QUEUE.send(orderMessage);
        
        console.log('✅ Order queued for processing:', session.id);
        break;
      }
      
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session;
        
        // Send to queue for async processing
        const orderMessage: OrderMessage = {
          type: 'checkout.completed',
          sessionId: session.id,
          customerId: session.customer as string | undefined,
          customerEmail: session.customer_email || undefined,
          amountTotal: session.amount_total || 0,
          currency: session.currency || 'usd',
          metadata: { ...session.metadata, async_payment: true },
          timestamp: new Date().toISOString(),
        };
        
        await env.ORDER_QUEUE.send(orderMessage);
        
        console.log('✅ Async payment queued for processing:', session.id);
        break;
      }
      
      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        
        // Send failure to queue
        const failureMessage: OrderMessage = {
          type: 'payment.failed',
          sessionId: paymentIntent.id,
          customerEmail: paymentIntent.receipt_email || undefined,
          amountTotal: paymentIntent.amount,
          currency: paymentIntent.currency,
          metadata: { 
            failure_code: paymentIntent.last_payment_error?.code,
            failure_message: paymentIntent.last_payment_error?.message,
          },
          timestamp: new Date().toISOString(),
        };
        
        await env.ORDER_QUEUE.send(failureMessage);
        
        console.log('❌ Payment failure queued:', paymentIntent.id);
        break;
      }
      
      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error processing webhook:', error);
    return new Response('Webhook handler failed', { status: 500 });
  }
};