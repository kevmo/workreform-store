#!/bin/bash

echo "🚀 Setting up WorkReform Store..."

# Create D1 database
echo "Creating D1 database..."
wrangler d1 create workreform-store

# Run migrations
echo "Running database migrations..."
wrangler d1 execute workreform-store --file=./migrations/0001_create_orders.sql

# Create Queues
echo "Creating order processing queue..."
wrangler queues create order-processing

echo "Creating dead letter queue..."
wrangler queues create order-dlq

# Set up secrets
echo "Setting up Stripe secrets..."
echo "Please enter your Stripe Secret Key:"
read -s STRIPE_SECRET_KEY
wrangler secret put STRIPE_SECRET_KEY <<< "$STRIPE_SECRET_KEY"

echo "Please enter your Stripe Publishable Key:"
read -s STRIPE_PUBLISHABLE_KEY
wrangler secret put STRIPE_PUBLISHABLE_KEY <<< "$STRIPE_PUBLISHABLE_KEY"

echo "Please enter your Stripe Webhook Secret:"
read -s STRIPE_WEBHOOK_SECRET
wrangler secret put STRIPE_WEBHOOK_SECRET <<< "$STRIPE_WEBHOOK_SECRET"

echo "✅ Setup complete! Update your wrangler.toml with the IDs shown above."
echo ""
echo "To deploy:"
echo "  npm run build"
echo "  wrangler deploy"
echo ""
echo "To set up Stripe webhook:"
echo "  stripe listen --forward-to https://your-worker.workers.dev/api/webhook/stripe"