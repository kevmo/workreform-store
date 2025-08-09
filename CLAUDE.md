# WorkReform Store - Development Guide

## Project Overview
E-commerce store built with:
- Astro for static site generation
- Cloudflare Workers for API and dynamic functionality
- Stripe for payment processing
- Cloudflare KV/D1 for data storage
- Durable Objects for cart state management

## Architecture

### Frontend
- Astro with content collections for products
- Static assets served via Workers
- Interactive components for cart/checkout

### Backend
- Workers API endpoints at `/api/*`
- Durable Objects for cart sessions
- Webhooks for order fulfillment

## Key Implementation Notes

### Stripe Integration

#### Checkout Sessions
- Use Stripe-hosted checkout for PCI compliance
- Create sessions with line items from cart
- Include customer email for receipts
- Set success_url and cancel_url

#### Webhook Handling
- Verify webhook signatures for security
- Handle `checkout.session.completed` for fulfillment
- Store webhook endpoint secret in environment

#### Important Stripe Events
- `checkout.session.completed` - Payment successful, fulfill order
- `checkout.session.async_payment_succeeded` - For delayed payment methods
- `payment_intent.payment_failed` - Handle failed payments

#### Security Best Practices
- Always verify webhook signatures
- Use HTTPS for all endpoints
- Store API keys securely in environment variables
- Implement idempotency for webhook handlers

### Cart Management with Durable Objects
- Each user session gets a unique cart instance
- Cart state persists across requests
- Real-time updates without external state management
- Automatic cleanup of abandoned carts

### Data Storage
- **KV**: Product catalog cache, session data
- **D1**: Orders, customer data, fulfillment tracking

### Environment Variables Required
```
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PUBLISHABLE_KEY
```

### Testing
- Use Stripe test mode
- Test cards: 4242 4242 4242 4242
- Webhook testing: stripe listen --forward-to localhost:8788/api/webhook

## Project Structure
```
/src
  /content
    /products     - Product markdown files
  /pages         - Astro pages
  /components    - UI components
  /layouts       - Page layouts
/functions
  /api           - Workers API routes
/public          - Static assets
```

## Deployment
1. Build Astro: `npm run build`
2. Deploy Workers: `wrangler deploy`
3. Configure secrets: `wrangler secret put STRIPE_SECRET_KEY`

## Common Commands
- `npm run dev` - Start Astro dev server
- `wrangler dev` - Start Workers dev server
- `npm run build` - Build for production
- `wrangler deploy` - Deploy to Cloudflare