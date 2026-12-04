// WebMCP Commerce Storefront (/mcp/commerce/)
(function () {
  'use strict';

  const PRODUCTS = [
    { sku: 'LAPTOP-PRO-14', name: 'Ultrabook Pro 14"', category: 'laptop', priceUsd: 1199, stock: 14 },
    { sku: 'USB4-DOCK-4K', name: 'Thunderbolt 4 Dock', category: 'accessory', priceUsd: 229, stock: 32 },
    { sku: 'ERGO-MOUSE-2', name: 'Wireless Travel Mouse', category: 'accessory', priceUsd: 79, stock: 48 },
    { sku: 'STUDIO-MON-27', name: '4K Studio Display 27"', category: 'display', priceUsd: 1599, stock: 6 },
  ];

  const PROMOS = { SAVE15: 0.15, WEBMCP10: 0.10 };

  const store = {
    cart: [],
    promoCode: null,
    discountPct: 0,
  };
  window.__webMcpCommerceStore = store;

  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const productGrid = document.getElementById('productGrid');
  const cartItemsList = document.getElementById('cartItemsList');
  const cartTotalBadge = document.getElementById('cartTotalBadge');
  const cartSummaryJson = document.getElementById('cartSummaryJson');

  function computeSummary() {
    const subtotalUsd = Number(
      store.cart.reduce((sum, item) => sum + item.priceUsd * item.quantity, 0).toFixed(2)
    );
    const discountUsd = Number((subtotalUsd * store.discountPct).toFixed(2));
    const totalUsd = Number((subtotalUsd - discountUsd).toFixed(2));
    return {
      items: store.cart.map((c) => ({ ...c })),
      itemCount: store.cart.reduce((n, c) => n + c.quantity, 0),
      promoCode: store.promoCode,
      subtotalUsd,
      discountUsd,
      totalUsd,
    };
  }

  function render() {
    productGrid.innerHTML = PRODUCTS.map(
      (p) =>
        `<div class="product-card" data-sku="${p.sku}">` +
        `<div>` +
        `<span class="badge">${p.category}</span>` +
        `<h3 style="font-size:0.92rem;margin:0.4rem 0 0.15rem;">${p.name}</h3>` +
        `<div style="font-size:0.78rem;color:var(--text-muted);font-family:var(--font-mono);">${p.sku} · ${p.stock} in stock</div>` +
        `</div>` +
        `<div style="display:flex;justify-content:space-between;align-items:center;">` +
        `<span class="product-price">$${p.priceUsd}</span>` +
        `<button type="button" class="btn btn-small" data-add-sku="${p.sku}">Add</button>` +
        `</div>` +
        `</div>`
    ).join('');

    productGrid.querySelectorAll('[data-add-sku]').forEach((btn) => {
      btn.addEventListener('click', () => addItem(btn.getAttribute('data-add-sku'), 1));
    });

    const summary = computeSummary();
    cartTotalBadge.textContent = `$${summary.totalUsd.toFixed(2)}`;
    if (!summary.items.length) {
      cartItemsList.innerHTML = `<li class="task-item">Cart is empty — invoke <code>addToCart</code> to add products.</li>`;
    } else {
      cartItemsList.innerHTML = summary.items
        .map(
          (item) =>
            `<li class="task-item" data-cart-sku="${item.sku}">` +
            `<strong>${item.name}</strong> × ${item.quantity} — $${(item.priceUsd * item.quantity).toFixed(2)}` +
            `</li>`
        )
        .join('');
    }
    cartSummaryJson.textContent = JSON.stringify(summary, null, 2);
  }

  function addItem(sku, quantity) {
    const product = PRODUCTS.find((p) => p.sku.toLowerCase() === String(sku || '').toLowerCase());
    if (!product) {
      throw new Error(`Unknown SKU: ${sku}`);
    }
    const qty = Math.max(1, Math.min(20, Number(quantity || 1)));
    const existing = store.cart.find((c) => c.sku === product.sku);
    if (existing) {
      existing.quantity += qty;
    } else {
      store.cart.push({ sku: product.sku, name: product.name, priceUsd: product.priceUsd, quantity: qty });
    }
    render();
    return computeSummary();
  }

  async function initTools() {
    const mc = document.modelContext;
    if (!mc || typeof mc.registerTool !== 'function') {
      statusIndicator.className = 'status-indicator unavailable';
      statusText.textContent = 'document.modelContext unavailable';
      return;
    }

    const tools = [
      {
        name: 'listProducts',
        description: 'List available hardware products, optionally filtered by category.',
        inputSchema: {
          type: 'object',
          properties: {
            category: { type: 'string', description: 'Optional category filter (laptop, accessory, display).' },
          },
        },
        async execute(args) {
          const cat = String(args?.category || '').trim().toLowerCase();
          const items = cat ? PRODUCTS.filter((p) => p.category === cat) : PRODUCTS;
          return JSON.stringify({ count: items.length, products: items });
        },
      },
      {
        name: 'getProductDetails',
        description: 'Retrieve SKU pricing and stock details for a single product.',
        inputSchema: {
          type: 'object',
          properties: { sku: { type: 'string', description: 'Product SKU identifier.' } },
          required: ['sku'],
        },
        async execute(args) {
          const item = PRODUCTS.find((p) => p.sku.toLowerCase() === String(args?.sku || '').toLowerCase());
          if (!item) throw new Error(`Product not found: ${args?.sku}`);
          return JSON.stringify(item);
        },
      },
      {
        name: 'addToCart',
        description: 'Add one or more units of a product SKU to the live shopping cart.',
        inputSchema: {
          type: 'object',
          properties: {
            sku: { type: 'string', description: 'Product SKU (e.g. LAPTOP-PRO-14, USB4-DOCK-4K).' },
            quantity: { type: 'integer', minimum: 1, maximum: 20 },
          },
          required: ['sku'],
        },
        async execute(args) {
          return JSON.stringify(addItem(args?.sku, args?.quantity ?? 1));
        },
      },
      {
        name: 'applyPromoCode',
        description: 'Apply a promotional discount code to the active cart.',
        inputSchema: {
          type: 'object',
          properties: { code: { type: 'string', description: 'Promo code string (e.g. SAVE15).' } },
          required: ['code'],
        },
        async execute(args) {
          const code = String(args?.code || '').trim().toUpperCase();
          const pct = PROMOS[code];
          if (!pct) {
            return JSON.stringify({ applied: false, reason: 'invalid-code', summary: computeSummary() });
          }
          store.promoCode = code;
          store.discountPct = pct;
          render();
          return JSON.stringify({ applied: true, code, discountPct: pct * 100, summary: computeSummary() });
        },
      },
      {
        name: 'getCartSummary',
        description: 'Read current cart line items, subtotal, discount, and final total.',
        inputSchema: { type: 'object', properties: {} },
        async execute() {
          return JSON.stringify(computeSummary());
        },
      },
    ];

    const promise = (async () => {
      for (const tool of tools) {
        await mc.registerTool(tool);
      }
    })();
    if (typeof mc.waitForToolsUntil === 'function') {
      mc.waitForToolsUntil(promise);
    }
    await promise;
    statusIndicator.className = 'status-indicator available';
    statusText.textContent = `Available — ${tools.length} storefront tools registered`;
  }

  render();
  initTools();
})();
