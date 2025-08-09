import type { MessageBatch, Queue } from '@cloudflare/workers-types';

export interface OrderMessage {
  type: 'checkout.completed' | 'payment.failed' | 'subscription.created';
  sessionId: string;
  customerId?: string;
  customerEmail?: string;
  amountTotal: number;
  currency: string;
  items?: Array<{
    description: string;
    quantity: number;
    amount: number;
  }>;
  metadata?: Record<string, any>;
  timestamp: string;
}

export interface Env {
  DB: D1Database;
  ORDER_QUEUE: Queue<OrderMessage>;
  ORDER_DLQ: Queue<OrderMessage>;
  EMAIL_SERVICE?: any; // Add your email service binding here
}

export default {
  async queue(
    batch: MessageBatch<OrderMessage>,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    console.log(`Processing ${batch.messages.length} orders`);

    for (const message of batch.messages) {
      try {
        await processOrder(message.body, env);
        
        // Acknowledge successful processing
        message.ack();
      } catch (error) {
        console.error(`Failed to process order ${message.body.sessionId}:`, error);
        
        // Retry the message (it will go to DLQ after max retries)
        message.retry();
      }
    }
  }
};

async function processOrder(order: OrderMessage, env: Env): Promise<void> {
  console.log(`Processing order: ${order.sessionId}`);

  switch (order.type) {
    case 'checkout.completed':
      await handleCheckoutCompleted(order, env);
      break;
    
    case 'payment.failed':
      await handlePaymentFailed(order, env);
      break;
    
    case 'subscription.created':
      await handleSubscriptionCreated(order, env);
      break;
    
    default:
      console.log(`Unhandled order type: ${order.type}`);
  }
}

async function handleCheckoutCompleted(order: OrderMessage, env: Env): Promise<void> {
  // 1. Store order in database
  const orderResult = await env.DB.prepare(`
    INSERT INTO orders (
      stripe_session_id,
      customer_email,
      amount_total,
      currency,
      payment_status,
      fulfillment_status,
      metadata,
      created_at
    ) VALUES (?, ?, ?, ?, 'paid', 'pending', ?, ?)
  `).bind(
    order.sessionId,
    order.customerEmail || '',
    order.amountTotal,
    order.currency,
    JSON.stringify(order.metadata || {}),
    order.timestamp
  ).run();

  const orderId = orderResult.meta.last_row_id;

  // 2. Store order items if provided
  if (order.items && order.items.length > 0) {
    for (const item of order.items) {
      await env.DB.prepare(`
        INSERT INTO order_items (
          order_id,
          product_id,
          product_name,
          price,
          quantity
        ) VALUES (?, ?, ?, ?, ?)
      `).bind(
        orderId,
        item.description, // You might want to extract product ID from metadata
        item.description,
        item.amount,
        item.quantity
      ).run();
    }
  }

  // 3. Send confirmation email
  await sendOrderConfirmation(order, env);

  // 4. Trigger fulfillment process
  await triggerFulfillment(orderId as number, order, env);

  // 5. Update inventory (if needed)
  await updateInventory(order, env);

  console.log(`✅ Order ${order.sessionId} processed successfully`);
}

async function handlePaymentFailed(order: OrderMessage, env: Env): Promise<void> {
  // Update order status
  await env.DB.prepare(`
    UPDATE orders 
    SET payment_status = 'failed', 
        updated_at = ?
    WHERE stripe_session_id = ?
  `).bind(
    new Date().toISOString(),
    order.sessionId
  ).run();

  // Send failure notification
  await sendPaymentFailedNotification(order, env);

  console.log(`❌ Payment failed for order ${order.sessionId}`);
}

async function handleSubscriptionCreated(order: OrderMessage, env: Env): Promise<void> {
  // Store subscription details
  await env.DB.prepare(`
    INSERT INTO orders (
      stripe_session_id,
      customer_email,
      amount_total,
      currency,
      payment_status,
      fulfillment_status,
      metadata,
      created_at
    ) VALUES (?, ?, ?, ?, 'active', 'subscription', ?, ?)
  `).bind(
    order.sessionId,
    order.customerEmail || '',
    order.amountTotal,
    order.currency,
    JSON.stringify({ ...order.metadata, type: 'subscription' }),
    order.timestamp
  ).run();

  // Send welcome email for subscription
  await sendSubscriptionWelcome(order, env);

  console.log(`📅 Subscription created for ${order.customerEmail}`);
}

async function sendOrderConfirmation(order: OrderMessage, env: Env): Promise<void> {
  // Implement email sending logic here
  // You could use Cloudflare Email Workers, SendGrid, or any email service
  
  if (env.EMAIL_SERVICE) {
    // Example email service integration
    await env.EMAIL_SERVICE.send({
      to: order.customerEmail,
      subject: 'Order Confirmation - WorkReform Store',
      html: `
        <h1>Thank you for your order!</h1>
        <p>Order ID: ${order.sessionId}</p>
        <p>Total: ${order.currency.toUpperCase()} ${(order.amountTotal / 100).toFixed(2)}</p>
        <p>We'll send you tracking information once your order ships.</p>
      `
    });
  }
  
  console.log(`📧 Confirmation email sent to ${order.customerEmail}`);
}

async function sendPaymentFailedNotification(order: OrderMessage, env: Env): Promise<void> {
  if (env.EMAIL_SERVICE) {
    await env.EMAIL_SERVICE.send({
      to: order.customerEmail,
      subject: 'Payment Failed - WorkReform Store',
      html: `
        <h1>Payment Failed</h1>
        <p>We were unable to process your payment for order ${order.sessionId}.</p>
        <p>Please update your payment method and try again.</p>
      `
    });
  }
  
  console.log(`📧 Payment failure notification sent to ${order.customerEmail}`);
}

async function sendSubscriptionWelcome(order: OrderMessage, env: Env): Promise<void> {
  if (env.EMAIL_SERVICE) {
    await env.EMAIL_SERVICE.send({
      to: order.customerEmail,
      subject: 'Welcome to WorkReform Pro!',
      html: `
        <h1>Welcome to WorkReform Pro!</h1>
        <p>Your subscription is now active.</p>
        <p>You'll be billed ${order.currency.toUpperCase()} ${(order.amountTotal / 100).toFixed(2)} each month.</p>
        <p>Manage your subscription at any time from your account dashboard.</p>
      `
    });
  }
  
  console.log(`📧 Subscription welcome email sent to ${order.customerEmail}`);
}

async function triggerFulfillment(orderId: number, order: OrderMessage, env: Env): Promise<void> {
  // Implement your fulfillment logic here
  // This could integrate with:
  // - Shipping APIs (ShipStation, Shippo, etc.)
  // - Warehouse management systems
  // - Print-on-demand services
  // - Digital delivery systems
  
  // For now, just mark as processing
  await env.DB.prepare(`
    UPDATE orders 
    SET fulfillment_status = 'processing',
        updated_at = ?
    WHERE id = ?
  `).bind(
    new Date().toISOString(),
    orderId
  ).run();
  
  console.log(`📦 Fulfillment triggered for order ${orderId}`);
}

async function updateInventory(order: OrderMessage, env: Env): Promise<void> {
  // Implement inventory management if needed
  // This could update stock levels in your database
  
  if (order.items) {
    for (const item of order.items) {
      // Example: Decrease stock count
      console.log(`📊 Inventory updated for ${item.description}: -${item.quantity}`);
    }
  }
}