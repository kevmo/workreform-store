/**
 * Cart Durable Object
 * 
 * Manages shopping cart state using Cloudflare Durable Objects.
 * Each user session gets a unique cart instance that persists state
 * across requests without needing external databases.
 * 
 * Features:
 * - Automatic cart expiration after 30 minutes of inactivity
 * - Real-time cart updates without race conditions
 * - Built-in persistence and consistency guarantees
 * 
 * Documentation: https://developers.cloudflare.com/durable-objects/
 */

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  description?: string;
}

export interface Cart {
  items: CartItem[];
  total: number;
  createdAt: number;
  updatedAt: number;
}

export class CartDurableObject {
  state: DurableObjectState;
  cart: Cart;
  env: any;

  constructor(state: DurableObjectState, env: any) {
    this.state = state;
    this.env = env;
    this.cart = {
      items: [],
      total: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    await this.loadCart();
    
    // Aggressive auto-expire: 30 minutes for ANY cart
    const TTL_MINUTES = 30;
    const expirationTime = this.cart.updatedAt + (TTL_MINUTES * 60 * 1000);
    if (Date.now() > expirationTime) {
      await this.clearCart();
      return new Response(JSON.stringify({ error: 'Cart expired' }), { 
        status: 410,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    // Always schedule self-destruct alarm after inactivity
    await this.state.storage.setAlarm(Date.now() + TTL_MINUTES * 60 * 1000);

    switch (path) {
      case '/add':
        return this.addItem(request);
      case '/remove':
        return this.removeItem(request);
      case '/update':
        return this.updateQuantity(request);
      case '/get':
        return this.getCart();
      case '/clear':
        return this.clearCart();
      default:
        return new Response('Not found', { status: 404 });
    }
  }

  async loadCart() {
    const stored = await this.state.storage.get<Cart>('cart');
    if (stored) {
      this.cart = stored;
    }
  }

  async saveCart() {
    this.cart.updatedAt = Date.now();
    await this.state.storage.put('cart', this.cart);
  }

  async addItem(request: Request): Promise<Response> {
    const item = await request.json() as CartItem;
    
    const existingIndex = this.cart.items.findIndex(i => i.id === item.id);
    if (existingIndex >= 0) {
      this.cart.items[existingIndex].quantity += item.quantity;
    } else {
      this.cart.items.push(item);
    }
    
    this.calculateTotal();
    await this.saveCart();
    
    return new Response(JSON.stringify(this.cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  async removeItem(request: Request): Promise<Response> {
    const { id } = await request.json();
    this.cart.items = this.cart.items.filter(item => item.id !== id);
    this.calculateTotal();
    await this.saveCart();
    
    return new Response(JSON.stringify(this.cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  async updateQuantity(request: Request): Promise<Response> {
    const { id, quantity } = await request.json();
    const item = this.cart.items.find(i => i.id === id);
    
    if (item) {
      if (quantity <= 0) {
        this.cart.items = this.cart.items.filter(i => i.id !== id);
      } else {
        item.quantity = quantity;
      }
      this.calculateTotal();
      await this.saveCart();
    }
    
    return new Response(JSON.stringify(this.cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  async getCart(): Promise<Response> {
    return new Response(JSON.stringify(this.cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  async clearCart(): Promise<Response> {
    this.cart = {
      items: [],
      total: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await this.saveCart();
    
    return new Response(JSON.stringify(this.cart), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  calculateTotal() {
    this.cart.total = this.cart.items.reduce(
      (sum, item) => sum + (item.price * item.quantity),
      0
    );
  }
  
  async alarm() {
    // Auto-delete the entire Durable Object after TTL
    await this.state.storage.deleteAll();
  }
}