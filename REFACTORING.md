# WorkReform Store - Refactoring Plan

## 1. API Architecture Issues
- **Duplicate checkout endpoints**: `/src/pages/api/create-checkout.ts` and `/functions/api/checkout/create.ts` - consolidate to one
- **Inconsistent RPC naming**: `/add`, `/update` vs `/remove`, `/clear` - standardize to `/add-item`, `/update-item`, `/remove-item`, `/clear-cart`
- **Missing error responses**: No consistent error format across endpoints

## 2. Type Safety Problems
- `any` types everywhere: `cart-do.ts:20`, `cart-do.ts:22`, `create-checkout.ts:14`
- Missing proper Cloudflare Workers types
- No shared types between frontend and backend
- No validation on incoming data

## 3. Durable Object Issues
- Cart state not properly initialized from storage in constructor
- Alarm cleanup doesn't properly terminate the DO
- No proper error handling for storage operations
- Missing proper TypeScript types for DO environment

## 4. Security & Validation
- No input validation on cart operations
- No price verification (client sends prices!)
- Missing CORS headers
- No rate limiting
- Cookie security could be improved (add Secure flag for production)

## 5. Code Duplication
- Response creation repeated throughout
- Two different Stripe implementations
- Cart total calculation could be a computed property

## 6. Missing Features from CLAUDE.md
- No webhook handler implementation
- No order storage in D1
- No KV cache for products
- No fulfillment tracking
- Missing success/cancel pages

## 7. Configuration Issues
- Placeholder IDs in `wrangler.toml`
- No environment-specific configs
- Missing local development setup for Workers

## 8. Performance Issues
- Loading cart from storage on every request
- No caching strategy
- Inefficient cart expiration check

## 9. Developer Experience
- No proper error types
- No logging strategy
- Missing development scripts for both servers
- No tests

## Priority Order
1. Fix configuration for local development
2. Consolidate API endpoints and fix architecture
3. Add proper types and validation
4. Implement missing security features
5. Add missing features (webhooks, D1, etc.)