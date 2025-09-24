# WorkReform Store - Architecture Document

## Overview
E-commerce platform for WorkReform merchandise deployed at store.workreform.us, built entirely on Cloudflare's edge infrastructure for maximum performance and scalability.

## Core Architecture Principles
- **Edge-first**: All compute happens at Cloudflare edge locations closest to users
- **Serverless**: No traditional servers, automatic scaling from 0 to millions
- **Stateful when needed**: Durable Objects for cart state management
- **Event-driven**: Webhooks and queues for asynchronous processing
- **Cost-effective**: Pay only for actual usage, no idle infrastructure

## Technology Stack

### Frontend
- **Astro**: Static site generator with hybrid rendering
  - Static product pages for SEO and performance
  - Dynamic API routes compiled into Workers
  - Content collections for product management

### Backend (Cloudflare Workers)
- **Runtime**: V8 isolates for sub-millisecond cold starts
- **Language**: TypeScript
- **API Routes**: `/api/*` endpoints handled by Workers
- **Deployment**: Single `_worker.js` bundle via Wrangler

### Data Storage Strategy

#### Astro Content Collections (Products)
**Primary product data source:**
- Products defined as Markdown files in `/src/content/products/`
- Built at deploy time - no runtime database queries needed
- Type-safe with Zod schema validation
- Includes: name, price, description, images, Stripe price IDs

**Example product file:**
```markdown
---
title: "Union Strong T-Shirt"
price: 25.00
stripePriceId: "price_1234567890"
image: "/images/union-tshirt.jpg"
description: "100% cotton, union-made"
---
Product details and story here...
```

#### KV (Key-Value Store) - Optional
**Limited use cases:**
- Session data if not using cookies
- Feature flags for A/B testing
- Temporary rate limiting data

**Note:** We don't need KV for product data since Astro content collections handle this at build time

#### D1 (SQL Database)
**Use Cases:**
- Order history
- Customer records
- Fulfillment tracking
- Analytics/reporting

**Schema Considerations:**
- Orders table with Stripe references
- Customers table linked to Stripe Customer IDs
- Fulfillment status tracking
- Audit logs for compliance

#### Durable Objects
**Current Use:** Cart management
- Each user session gets unique cart instance
- Real-time state without external dependencies
- Automatic cleanup after inactivity

**Architecture:**
```typescript
class CartDurableObject {
  private state: DurableObjectState;
  private items: CartItem[] = [];

  // Persistent cart operations
  async addItem(product: Product) { }
  async removeItem(productId: string) { }
  async getCart() { }
  async clear() { }
}
```

#### R2 (Object Storage)
**Recommended for:**
- Product images
- Downloadable products (if any)
- Order invoices/receipts
- Static assets over 25MB

**Implementation Strategy:**
```typescript
// Direct image serving
app.get('/images/*', async (c) => {
  const object = await env.R2_BUCKET.get(key);
  return new Response(object.body, {
    headers: {
      'Cache-Control': 'public, max-age=31536000',
      'Content-Type': object.httpMetadata.contentType
    }
  });
});
```

## User Journey & Checkout Flow

### 1. Browse Phase
```mermaid
User -> CDN: Request product page
CDN -> User: Cached static HTML with embedded product data (instant)
```
- Product data (including prices) built into HTML at deploy time
- No API calls needed for browsing
- Images served from CDN or R2

### 2. Cart Management
```mermaid
User -> Worker: Add to cart
Worker -> Durable Object: Update cart state
Durable Object -> User: Confirm addition
User -> Worker: View cart
Worker -> Durable Object: Get current state
Durable Object -> User: Return cart items
```

### 3. Checkout Flow
```mermaid
User -> Worker: Initiate checkout
Worker -> Durable Object: Validate cart
Worker -> Stripe API: Create checkout session
Stripe -> User: Redirect to hosted checkout
User -> Stripe: Complete payment
Stripe -> Worker: Webhook (payment success)
Worker -> Queue: Process order
Worker -> D1: Store order record
Queue -> Worker: Fulfillment tasks
```

### 4. Post-Purchase
- Immediate: Order confirmation page
- Async: Email confirmation (via MailChannels/Resend)
- Async: Fulfillment processing via queue
- Long-term: Order history in D1

## Caching Strategy

### Multi-Layer Cache Architecture

1. **Browser Cache**
   - Static assets: 1 year
   - Product images: 1 year
   - API responses: No cache (real-time)

2. **CDN Cache (Cloudflare)**
   - HTML pages: 1 hour (product pages are static)
   - CSS/JS: 1 year with hash versioning
   - API routes: Bypass cache
   - Images: 1 year

3. **Durable Object Memory**
   - Cart data: Until checkout or timeout (30 min inactive)
   - Session state: 30 minutes rolling

**Note:** Since products are built at deploy time via Astro content collections, we don't need runtime caching for product data. Updates require a new deployment, which ensures consistency.

## Queue Architecture

### Order Processing Queue
```typescript
interface OrderMessage {
  orderId: string;
  stripeSessionId: string;
  items: CartItem[];
  customer: CustomerInfo;
  timestamp: number;
}

// Producer (webhook handler)
await env.ORDER_QUEUE.send(orderMessage);

// Consumer (batch processor)
async queue(batch: MessageBatch<OrderMessage>) {
  for (const message of batch.messages) {
    try {
      await processOrder(message.body);
      message.ack();
    } catch (error) {
      message.retry();
    }
  }
}
```

### Dead Letter Queue
- Failed orders after 3 retries
- Manual review process
- Alert notifications for failures

## Security Considerations

### API Security
- **Stripe Webhook Validation**: Signature verification required
- **CORS**: Configured for store.workreform.us only
- **Rate Limiting**: Built-in Workers rate limiting
- **Input Validation**: Zod/runtime type checking

### Secret Management
```bash
# Production secrets (never in code)
wrangler secret put STRIPE_SECRET_KEY --env production
wrangler secret put STRIPE_WEBHOOK_SECRET --env production
wrangler secret put STRIPE_PUBLISHABLE_KEY --env production

# Optional service secrets
wrangler secret put MAILCHANNELS_API_KEY --env production
wrangler secret put ANALYTICS_KEY --env production
```

### Data Privacy
- PCI compliance via Stripe hosted checkout
- No credit card data stored
- Customer PII in D1 with encryption at rest
- GDPR considerations for EU customers

## Performance Optimizations

### Edge Rendering Strategy
1. **Static Generation**: Product pages, category pages
2. **Edge SSR**: Cart page, account pages
3. **API Routes**: Checkout, cart updates
4. **Streaming**: Large product catalogs

### Resource Optimization
- **Image Optimization**: Cloudflare Image Resizing
- **Bundle Splitting**: Separate vendor/app chunks
- **Lazy Loading**: Below-fold content and images
- **Prefetching**: Next likely navigation

### Database Optimization
- **D1 Read Replicas**: Geo-distributed reads
- **Query Optimization**: Indexed lookups
- **Batch Operations**: Queue processing
- **Connection Pooling**: Built into D1

## Monitoring & Analytics

### Cloudflare Analytics Engine
```typescript
// Track conversion funnel
await env.ANALYTICS.writeDataPoint({
  indexes: ['store.workreform.us'],
  doubles: [cartValue],
  blobs: ['checkout_initiated', userId, productIds]
});
```

### Key Metrics
- Page load times (Core Web Vitals)
- Checkout conversion rate
- Cart abandonment rate
- API response times
- Error rates by endpoint

## Deployment Architecture

### Environments
1. **Development**: Local Wrangler dev server
2. **Staging**: staging.workreform.us (optional)
3. **Production**: store.workreform.us

### CI/CD Pipeline
```yaml
# GitHub Actions example
- Build Astro
- Run tests
- Deploy to staging
- Smoke tests
- Deploy to production
- Verify deployment
```

### Rollback Strategy
- Wrangler deployment history
- Instant rollback via Cloudflare dashboard
- Database migrations versioned separately

## Scaling Considerations

### Current Limits
- Workers: 10ms CPU time (50ms for paid)
- Durable Objects: Unlimited storage, 30s request duration
- KV: 25MB value size, unlimited keys
- D1: 10GB database size
- R2: Unlimited storage

### Growth Planning
1. **Traffic Scaling**: Automatic with Workers
2. **Data Scaling**: D1 sharding if needed
3. **Geographic Scaling**: Multi-region deployment
4. **Feature Scaling**: Modular architecture

## Cost Optimization

### Cloudflare Workers Pricing
- First 100,000 requests/day free
- $0.50 per million requests after
- Durable Objects: $0.15/million requests + storage

### Optimization Strategies
1. Aggressive caching in KV
2. Batch queue processing
3. Image optimization via Cloudflare
4. Static generation where possible

## Future Enhancements

### Phase 2 Features
- Customer accounts with order history
- Inventory management
- Discount codes and promotions
- Email marketing integration
- Advanced analytics dashboard

### Phase 3 Features
- Multi-currency support
- Subscription products
- Digital downloads
- Affiliate program
- Mobile app API

## Development Workflow

### Local Development
```bash
# Start Astro dev server
npm run dev

# Test Workers locally
wrangler dev --local

# Test with remote bindings
wrangler dev --remote
```

### Testing Strategy
- Unit tests for business logic
- Integration tests for API endpoints
- E2E tests for critical paths
- Load testing before major releases

## Disaster Recovery

### Backup Strategy
- D1: Automatic daily backups
- Source code: Git repository
- Secrets: Secure password manager
- Documentation: Version controlled

### Recovery Time Objectives
- RTO: < 5 minutes (redeploy)
- RPO: < 1 hour (data loss)
- Degraded mode: Serve static content if APIs fail