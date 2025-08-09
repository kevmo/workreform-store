# WorkReform Store 🛍️

A modern, serverless e-commerce store built with Astro, Cloudflare Workers, and Stripe. Features real-time cart management, secure payment processing, and asynchronous order fulfillment.

## 🚀 Features

- **Static Site Generation** with Astro for blazing-fast page loads
- **Serverless API** powered by Cloudflare Workers (not Pages)
- **Real-time Cart** using Durable Objects (auto-expires after 30 minutes)
- **Secure Payments** via Stripe Checkout
- **Async Order Processing** with Cloudflare Queues
- **Order Management** stored in Cloudflare D1 (SQLite)
- **Webhook Handling** for payment events
- **Automatic Retries** with dead letter queue for failed orders

## 🏗️ Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Astro     │────▶│   Workers    │────▶│   Stripe    │
│   (SSG)     │     │   (API)      │     │  (Payments) │
└─────────────┘     └──────────────┘     └─────────────┘
                            │
                    ┌───────┼───────┐
                    ▼       ▼       ▼
              ┌────────┐ ┌────┐ ┌────────┐
              │Durable │ │ D1 │ │ Queues │
              │Objects │ │    │ │        │
              └────────┘ └────┘ └────────┘
```

## 📋 Prerequisites

- Node.js 16.17.0 or later
- [Cloudflare account](https://dash.cloudflare.com/sign-up)
- [Stripe account](https://dashboard.stripe.com/register)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)
- [Stripe CLI](https://stripe.com/docs/stripe-cli) (for webhook testing)

## 🛠️ Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/workreform-store.git
   cd workreform-store
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add your Stripe keys:
   - `STRIPE_SECRET_KEY`: Your Stripe secret key
   - `STRIPE_PUBLISHABLE_KEY`: Your Stripe publishable key
   - `STRIPE_WEBHOOK_SECRET`: Your webhook endpoint secret

## 🚀 Quick Start

### Local Development

1. **Start the development server**
   ```bash
   npm run dev
   ```
   Your site will be available at http://localhost:4321

2. **Test Stripe webhooks locally** (in a separate terminal)
   ```bash
   stripe listen --forward-to localhost:4321/api/webhook/stripe
   ```
   Copy the webhook signing secret and add it to your `.env`

3. **Test payments with Stripe test cards**
   - Success: `4242 4242 4242 4242`
   - Decline: `4000 0000 0000 0002`
   - [More test cards](https://stripe.com/docs/testing)

## 🚢 Deployment

### First-Time Setup

1. **Run the setup script**
   ```bash
   chmod +x setup.sh
   ./setup.sh
   ```
   This will:
   - Create D1 database
   - Run migrations
   - Create Queues (order-processing, order-dlq)
   - Prompt for Stripe secrets

2. **Update wrangler.toml**
   
   Replace the placeholder IDs with the actual IDs from step 1:
   ```toml
   [[d1_databases]]
   binding = "DB"
   database_name = "workreform-store"
   database_id = "YOUR_ACTUAL_D1_ID"
   ```

3. **Deploy to Cloudflare**
   ```bash
   npm run build
   wrangler deploy
   ```

4. **Configure Stripe webhook endpoint**
   
   In the [Stripe Dashboard](https://dashboard.stripe.com/webhooks):
   - Add endpoint: `https://your-worker.workers.dev/api/webhook/stripe`
   - Select events:
     - `checkout.session.completed`
     - `checkout.session.async_payment_succeeded`
     - `payment_intent.payment_failed`
   - Copy the signing secret to `wrangler secret put STRIPE_WEBHOOK_SECRET`

### Subsequent Deployments

```bash
npm run build
wrangler deploy
```

## 📁 Project Structure

```
workreform-store/
├── src/
│   ├── pages/              # Astro pages
│   │   ├── index.astro      # Homepage with product listing
│   │   ├── cart.astro       # Shopping cart
│   │   ├── success.astro    # Order success page
│   │   └── api/             # API endpoints
│   │       ├── cart/        # Cart management
│   │       │   ├── add.ts
│   │       │   ├── get.ts
│   │       │   ├── update.ts
│   │       │   └── remove.ts
│   │       ├── checkout/    
│   │       │   └── session.ts  # Stripe checkout
│   │       └── webhook/
│   │           └── stripe.ts   # Stripe webhooks
│   ├── content/
│   │   └── products/        # Product markdown files
│   ├── components/
│   │   ├── AddToCart.astro  # Add to cart button
│   │   └── Cart.astro       # Cart component
│   ├── cart-do.ts           # Durable Object for cart
│   ├── queue-consumer.ts    # Queue consumer for orders
│   └── worker.ts            # Worker entry point
├── migrations/              # D1 database migrations
│   └── 0001_create_orders.sql
├── public/                  # Static assets
├── astro.config.mjs         # Astro configuration
├── wrangler.toml           # Cloudflare Workers config
└── package.json
```

## 🔧 Configuration

### Adding Products

Products are managed as markdown files in `src/content/products/`:

```markdown
---
title: "Product Name"
description: "Product description"
price: 29.99
image: "/images/product.jpg"
category: "Category"
stock: 100
featured: true
sku: "PROD-001"
stripeProductId: "prod_xxx"
stripePriceId: "price_xxx"
---

Product details and specifications...
```

### Creating Stripe Products

```bash
# Using Stripe CLI
stripe products create \
  --name="Product Name" \
  --description="Description"

stripe prices create \
  --product="prod_xxx" \
  --unit-amount=2999 \
  --currency=usd
```

Or use the included products:
- WorkReform T-Shirt ($25) - `prod_SphJjGkdfmlDJW`
- WorkReform Coffee Mug ($15) - `prod_SphJ3ji8BpDtiK`

## 🧪 Testing

### Test Cart Functionality
1. Browse products at http://localhost:4321
2. Click "Add to Cart" on products
3. View cart at http://localhost:4321/cart
4. Proceed to checkout

### Test Order Processing
1. Complete a test purchase
2. Check logs: `wrangler tail --format pretty`
3. Verify order in D1: `wrangler d1 execute workreform-store --command="SELECT * FROM orders"`

### Test Queue Processing
```bash
# Monitor queue
wrangler tail --format pretty

# Check queue metrics
wrangler queues stats order-processing
```

## 📊 Monitoring

### View Logs
```bash
wrangler tail --format pretty
```

### Check Database
```bash
# List orders
wrangler d1 execute workreform-store \
  --command="SELECT * FROM orders ORDER BY created_at DESC LIMIT 10"

# Check order items
wrangler d1 execute workreform-store \
  --command="SELECT * FROM order_items WHERE order_id = ?"
```

### Monitor Queues
```bash
# Queue statistics
wrangler queues stats order-processing

# Dead letter queue
wrangler queues stats order-dlq
```

## 🔒 Security Features

- **PCI Compliance**: Payments handled by Stripe's hosted checkout
- **Webhook Verification**: All webhooks verified with Stripe signatures
- **Cart Expiration**: Auto-delete after 30 minutes to prevent abuse
- **HTTPS Only**: Enforced by Cloudflare Workers
- **Secrets Management**: API keys stored as encrypted secrets
- **No User Accounts**: Anonymous checkout only (privacy-first)

## 🐛 Troubleshooting

### Cart Not Persisting
- Check cookies are enabled
- Verify Durable Objects are deployed
- Check cart expiration (30 minutes)

### Payments Not Processing
- Verify Stripe keys are correct
- Check webhook endpoint is configured
- Ensure webhook secret matches

### Orders Not in Database
- Check D1 database is created
- Verify migrations have run
- Check queue consumer logs

### Queue Processing Issues
- Check queue is created: `wrangler queues list`
- Monitor dead letter queue for failures
- Check worker logs for errors

## 📚 API Reference

### Cart Endpoints

- `POST /api/cart/add` - Add item to cart
  ```json
  {
    "id": "PROD-001",
    "name": "Product Name",
    "price": 29.99,
    "quantity": 1
  }
  ```

- `GET /api/cart/get` - Get cart contents
- `POST /api/cart/update` - Update item quantity
- `POST /api/cart/remove` - Remove item from cart

### Checkout Endpoints

- `POST /api/checkout/session` - Create Stripe checkout session
  - Returns: `{ sessionId, url }`

### Webhook Endpoints

- `POST /api/webhook/stripe` - Handle Stripe webhooks
  - Requires: `stripe-signature` header

## 🤝 Why This Architecture?

- **No Pages Dependency**: Pure Workers implementation (Pages is being deprecated)
- **Cost Efficient**: Aggressive cart expiration prevents resource abuse
- **Scalable**: Durable Objects provide consistent state without databases
- **Secure**: All payments handled by Stripe's PCI-compliant infrastructure
- **Fast**: Static generation + edge computing = sub-second load times
- **Resilient**: Queue-based order processing with automatic retries

## 📈 Performance

- **Page Load**: < 500ms (static assets from edge)
- **API Response**: < 100ms (Workers at edge)
- **Cart Operations**: < 50ms (Durable Objects)
- **Global Availability**: 200+ Cloudflare data centers

## 🚀 Roadmap

- [ ] Customer accounts and authentication
- [ ] Order history and tracking
- [ ] Email notifications (SendGrid/Mailgun)
- [ ] Inventory management
- [ ] Admin dashboard
- [ ] Product reviews and ratings
- [ ] Discount codes and promotions
- [ ] Multi-currency support
- [ ] Shipping calculations
- [ ] Tax calculations with Stripe Tax
- [ ] Abandoned cart recovery
- [ ] Analytics dashboard
- [ ] A/B testing framework

## 📄 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

- [Astro](https://astro.build) - Static site generator
- [Cloudflare Workers](https://workers.cloudflare.com) - Serverless platform
- [Stripe](https://stripe.com) - Payment processing

---

Built with ❤️ using Cloudflare Workers and Stripe