import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  hashPassword,
  MANAGEMENT_ROLES,
  requireAuth,
  requireRoles,
  signSessionToken,
  STAFF_ROLES,
  verifyPassword,
} from './src/server/auth.ts';
import { computeBusinessAnalytics, computeDashboardKPIs, getDb, mutateDb } from './src/server/db.ts';
import { DELIVERY_ZONES, DISPATCH_HUB } from './src/server/seed.ts';
import {
  runBusinessAssistant,
  runDemandForecast,
  runHealthAssistant,
  runRobotBaristaChat,
} from './src/server/ai.ts';
import {
  CustomerReview,
  DrinkCustomization,
  EmployeeRecord,
  FinancialTransaction,
  MarketingCampaign,
  OrderItem,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  ROLE_LABELS,
  UserRole,
} from './src/shared/types.ts';

const PORT = 3000;

const app = express();
app.use(express.json({ limit: '1mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastEvent(type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

wss.on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() }));
});

// Helper: Calculate customized unit price server-side so client cannot tamper prices
function computeCustomizedPricePkr(basePricePkr: number, custom: DrinkCustomization): { unitPricePkr: number; costDelta: number } {
  let price = basePricePkr;
  let costDelta = 0;

  if (custom.size === 'Large (500ml)') {
    price += 160;
    costDelta += 45;
  } else if (custom.size === 'Cloud Bottle (750ml)') {
    price += 320;
    costDelta += 95;
  }

  if (custom.milk === 'Oat Milk') {
    price += 180;
    costDelta += 65;
  } else if (custom.milk === 'Almond Milk') {
    price += 160;
    costDelta += 55;
  } else if (custom.milk === 'Soy Milk') {
    price += 140;
    costDelta += 45;
  } else if (custom.milk === 'Lactose-Free Milk') {
    price += 120;
    costDelta += 40;
  }

  const flavorCount = Array.isArray(custom.flavors) ? custom.flavors.length : 0;
  price += flavorCount * 90;
  costDelta += flavorCount * 22;

  const toppingPrices: Record<string, number> = {
    'Pink Cloud Foam': 120,
    'Brown Sugar Boba': 150,
    'Whipped Cream': 100,
    'Crushed Pistachio': 140,
    'Marshmallow Fluff': 110,
    'Jelly Poppers': 130,
  };
  for (const top of custom.toppings || []) {
    price += toppingPrices[top] ?? 120;
    costDelta += 35;
  }

  return { unitPricePkr: price, costDelta };
}

// ---------- HEALTH & CONFIG ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, business: 'Gulp & Giggle', onlineOnly: true });
});

app.get('/api/meta', (_req, res) => {
  const db = getDb();
  res.json({
    ownerClaimed: db.ownerClaimed,
    deliveryZones: DELIVERY_ZONES,
    dispatchHub: DISPATCH_HUB,
    roleLabels: ROLE_LABELS,
    tollFreePlaceholder: '[INSERT VERIFIED TOLL-FREE NUMBER]',
  });
});

// ---------- AUTHENTICATION & PORTAL ACCESS ----------
app.post('/api/auth/register', (req, res) => {
  const { name, email, password, phone, address, cityZone, age, preferences, allergies, healthNotes } = req.body ?? {};
  if (!name || !email || !password || typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min 6 characters) are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  try {
    const created = mutateDb((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new Error('EMAIL_EXISTS');
      }
      const user = {
        id: `cust-${crypto.randomUUID().slice(0, 8)}`,
        name: String(name).trim(),
        email: normalizedEmail,
        role: 'customer' as UserRole,
        phone: phone ? String(phone).trim() : '',
        address: address ? String(address).trim() : '',
        cityZone: cityZone && DELIVERY_ZONES[cityZone] ? cityZone : 'Clifton & Defence (DHA)',
        loyaltyPoints: 100, // Welcome bonus points
        dietaryProfile: {
          age: age ? Number(age) : undefined,
          preferences: Array.isArray(preferences) ? preferences : [],
          allergies: Array.isArray(allergies) ? allergies : [],
          healthNotes: healthNotes ? String(healthNotes).trim() : '',
        },
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      return user;
    });

    const token = signSessionToken({
      userId: created.id,
      email: created.email,
      name: created.name,
      role: created.role,
    });

    const { passwordHash: _omit, ...safeUser } = created;
    res.status(201).json({ token, user: safeUser });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to register customer account.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (!user || !user.passwordHash || !verifyPassword(String(password), user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isDemoSession: Boolean(user.isDemoAccount),
  });

  const { passwordHash: _omit, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

app.post('/api/auth/claim-owner', (req, res) => {
  const { name, email, password } = req.body ?? {};
  if (!password || typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Owner password must be at least 8 characters.' });
    return;
  }
  const envPasscode = process.env.OWNER_PASSCODE;
  if (envPasscode && password !== envPasscode) {
    res.status(403).json({ error: 'Passcode does not match configured OWNER_PASSCODE.' });
    return;
  }

  try {
    const ownerUser = mutateDb((db) => {
      if (db.ownerClaimed && !envPasscode) {
        throw new Error('ALREADY_CLAIMED');
      }
      const cleanEmail = (email ? String(email) : 'owner@gulpgiggle.pk').trim().toLowerCase();
      const existing = db.users.find((u) => u.role === 'owner');
      if (existing) {
        existing.passwordHash = hashPassword(password);
        if (name) existing.name = String(name).trim();
        existing.email = cleanEmail;
        db.ownerClaimed = true;
        return existing;
      }
      const created = {
        id: 'emp-owner',
        name: name ? String(name).trim() : 'Mahnoor Zubair',
        email: cleanEmail,
        role: 'owner' as UserRole,
        loyaltyPoints: 0,
        dietaryProfile: { preferences: [], allergies: [] },
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      db.ownerClaimed = true;
      return created;
    });

    const token = signSessionToken({
      userId: ownerUser.id,
      email: ownerUser.email,
      name: ownerUser.name,
      role: 'owner',
    });

    const { passwordHash: _omit, ...safeUser } = ownerUser;
    res.json({ token, user: safeUser });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Owner portal has already been claimed. Please sign in with your owner credentials.' });
      return;
    }
    res.status(500).json({ error: 'Failed to claim owner portal.' });
  }
});

// Clearly-labelled Demo Portal Access so all 10 roles can be evaluated immediately
app.post('/api/auth/demo-login', (req, res) => {
  const { role } = req.body ?? {};
  const validRoles: UserRole[] = [
    'customer',
    'owner',
    'general_manager',
    'hr_manager',
    'finance_manager',
    'operations_manager',
    'marketing_manager',
    'supervisor',
    'employee',
    'rider',
  ];
  if (!validRoles.includes(role)) {
    res.status(400).json({ error: 'Invalid role selected.' });
    return;
  }

  const db = getDb();
  let demoUser = db.users.find((u) => u.role === role);
  if (!demoUser) {
    const matchingEmp = db.employees.find((e) => e.role === role);
    const matchingRider = role === 'rider' ? db.riders[0] : undefined;
    demoUser = {
      id: matchingEmp?.id ?? matchingRider?.id ?? `demo-${role}`,
      name: matchingEmp?.name ?? matchingRider?.name ?? `${ROLE_LABELS[role as UserRole]} Demo`,
      email: matchingEmp?.email ?? `${role}@gulpgiggle.pk`,
      role: role as UserRole,
      phone: matchingRider?.phone ?? '0300-5550100',
      address: 'Online Cloud Dispatch Hub',
      cityZone: 'Clifton & Defence (DHA)',
      loyaltyPoints: role === 'customer' ? 420 : 0,
      dietaryProfile: { preferences: [], allergies: [] },
      isDemoAccount: true,
      createdAt: new Date().toISOString(),
    };
  }

  const token = signSessionToken({
    userId: demoUser.id,
    email: demoUser.email,
    name: demoUser.name,
    role: demoUser.role,
    isDemoSession: true,
  });

  const { passwordHash: _omit, ...safeUser } = demoUser;
  res.json({ token, user: safeUser, isDemoSession: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const auth = req.authUser!;
  const found = db.users.find((u) => u.id === auth.userId);
  if (found) {
    const { passwordHash: _omit, ...safeUser } = found;
    res.json({ user: safeUser, isDemoSession: Boolean(auth.isDemoSession) });
    return;
  }
  res.json({
    user: {
      id: auth.userId,
      name: auth.name,
      email: auth.email,
      role: auth.role,
      loyaltyPoints: 0,
      dietaryProfile: { preferences: [], allergies: [] },
      isDemoAccount: Boolean(auth.isDemoSession),
    },
    isDemoSession: Boolean(auth.isDemoSession),
  });
});

app.patch('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const auth = req.authUser!;
  const { name, phone, address, cityZone, dietaryProfile } = req.body ?? {};
  const updatedUser = mutateDb((db) => {
    const idx = db.users.findIndex((u) => u.id === auth.userId);
    if (idx === -1) return null;
    const u = db.users[idx];
    if (name) u.name = String(name).trim();
    if (phone !== undefined) u.phone = String(phone).trim();
    if (address !== undefined) u.address = String(address).trim();
    if (cityZone && DELIVERY_ZONES[cityZone]) u.cityZone = cityZone;
    if (dietaryProfile) {
      u.dietaryProfile = {
        age: dietaryProfile.age ? Number(dietaryProfile.age) : u.dietaryProfile.age,
        preferences: Array.isArray(dietaryProfile.preferences) ? dietaryProfile.preferences : u.dietaryProfile.preferences,
        allergies: Array.isArray(dietaryProfile.allergies) ? dietaryProfile.allergies : u.dietaryProfile.allergies,
        healthNotes: dietaryProfile.healthNotes !== undefined ? String(dietaryProfile.healthNotes) : u.dietaryProfile.healthNotes,
      };
    }
    return u;
  });

  if (!updatedUser) {
    res.status(404).json({ error: 'Profile record not found.' });
    return;
  }
  const { passwordHash: _omit, ...safeUser } = updatedUser;
  res.json({ user: safeUser });
});

// ---------- PUBLIC MENU & CAMPAIGNS ----------
app.get('/api/menu', (_req, res) => {
  const db = getDb();
  res.json({ menu: db.menu });
});

app.get('/api/campaigns/active', (_req, res) => {
  const db = getDb();
  res.json({
    campaigns: db.campaigns
      .filter((c) => c.status === 'active')
      .map((c) => ({
        id: c.id,
        name: c.name,
        promoCode: c.promoCode,
        discountPct: c.discountPct,
        minOrderPkr: c.minOrderPkr,
      })),
  });
});

app.get('/api/reviews/public', (_req, res) => {
  const db = getDb();
  res.json({
    reviews: db.reviews.slice(0, 12),
  });
});

// ---------- CUSTOMER & LIVE ORDERS ----------
app.get('/api/orders/mine', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const auth = req.authUser!;
  const myOrders = db.orders
    .filter((o) => o.customerId === auth.userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ orders: myOrders });
});

app.get('/api/orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const auth = req.authUser!;
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (auth.role === 'customer' && order.customerId !== auth.userId) {
    res.status(403).json({ error: 'You can only view your own orders.' });
    return;
  }
  res.json({ order });
});

app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const auth = req.authUser!;
  const {
    items,
    address,
    cityZone,
    phone,
    paymentMethod,
    promoCode,
    redeemPoints,
    customerCoordinates,
  } = req.body ?? {};

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }
  if (!address || String(address).trim().length < 5) {
    res.status(400).json({ error: 'Please enter a complete delivery address.' });
    return;
  }

  const validZone = cityZone && DELIVERY_ZONES[cityZone] ? cityZone : 'Clifton & Defence (DHA)';
  const zoneMeta = DELIVERY_ZONES[validZone];
  const validPayment: PaymentMethod =
    paymentMethod === 'online_card' || paymentMethod === 'raast_wallet' || paymentMethod === 'cash_on_delivery'
      ? paymentMethod
      : 'cash_on_delivery';

  try {
    const newOrder = mutateDb((db) => {
      const builtItems: OrderItem[] = [];
      let subtotalPkr = 0;
      let totalCostPkr = 0;

      for (const rawItem of items) {
        const menuEntry = db.menu.find((m) => m.id === rawItem.menuItemId);
        if (!menuEntry) {
          throw new Error(`Invalid menu item: ${rawItem.menuItemId}`);
        }
        const qty = Math.max(1, Math.min(20, Number(rawItem.quantity) || 1));
        const custom: DrinkCustomization = {
          size: rawItem.customization?.size || 'Regular (350ml)',
          temperature: rawItem.customization?.temperature || 'Iced',
          sugarLevel: rawItem.customization?.sugarLevel || '50% Half',
          milk: rawItem.customization?.milk || 'Whole Dairy',
          flavors: Array.isArray(rawItem.customization?.flavors) ? rawItem.customization.flavors : [],
          toppings: Array.isArray(rawItem.customization?.toppings) ? rawItem.customization.toppings : [],
          specialInstructions: rawItem.customization?.specialInstructions || '',
        };
        const { unitPricePkr, costDelta } = computeCustomizedPricePkr(menuEntry.basePricePkr, custom);
        const unitCost = menuEntry.costPkr + costDelta;

        builtItems.push({
          menuItemId: menuEntry.id,
          name: menuEntry.name,
          quantity: qty,
          unitPricePkr,
          costPkr: unitCost,
          customization: custom,
        });

        subtotalPkr += unitPricePkr * qty;
        totalCostPkr += unitCost * qty;
      }

      // Promo code discount
      let discountPkr = 0;
      let appliedPromo: string | undefined;
      if (promoCode) {
        const codeUpper = String(promoCode).trim().toUpperCase();
        const campaign = db.campaigns.find(
          (c) => c.promoCode.toUpperCase() === codeUpper && c.status === 'active'
        );
        if (campaign && subtotalPkr >= campaign.minOrderPkr) {
          discountPkr = Math.round((subtotalPkr * campaign.discountPct) / 100);
          appliedPromo = campaign.promoCode;
          campaign.redemptions += 1;
          campaign.revenueGeneratedPkr += subtotalPkr - discountPkr;
        }
      }

      // Loyalty points redemption (1 point = PKR 1, up to 25% of subtotal)
      let loyaltyUsed = 0;
      const customerUser = db.users.find((u) => u.id === auth.userId);
      if (redeemPoints && customerUser && customerUser.loyaltyPoints > 0) {
        const maxRedeem = Math.min(customerUser.loyaltyPoints, Math.floor(subtotalPkr * 0.25));
        loyaltyUsed = maxRedeem;
        discountPkr += loyaltyUsed;
        customerUser.loyaltyPoints -= loyaltyUsed;
      }

      const deliveryFeePkr = subtotalPkr >= 3000 ? 0 : 120;
      const totalPkr = Math.max(0, subtotalPkr - discountPkr + deliveryFeePkr);
      const loyaltyPointsEarned = Math.max(5, Math.floor(totalPkr / 100));

      if (customerUser) {
        customerUser.loyaltyPoints += loyaltyPointsEarned;
        if (phone) customerUser.phone = String(phone).trim();
        customerUser.address = String(address).trim();
        customerUser.cityZone = validZone;
      }

      // Assign an on-shift barista automatically
      const availableBaristas = db.employees.filter(
        (e) => (e.department === 'Barista' || e.role === 'supervisor') && e.attendanceStatus === 'on_shift'
      );
      const assignedBarista =
        availableBaristas[db.orders.length % Math.max(1, availableBaristas.length)] || db.employees[0];
      if (assignedBarista) {
        assignedBarista.ordersTaken += 1;
        assignedBarista.ordersPending += 1;
      }

      // Decrement relevant inventory stocks cleanly
      const totalCups = builtItems.reduce((sum, i) => sum + i.quantity, 0);
      const packagingItem = db.inventory.find((i) => i.category === 'Packaging');
      if (packagingItem) {
        packagingItem.currentStock = Math.max(0, packagingItem.currentStock - totalCups);
      }
      const coffeeItem = db.inventory.find((i) => i.category === 'Coffee');
      if (coffeeItem) {
        coffeeItem.currentStock = Math.max(0, Number((coffeeItem.currentStock - totalCups * 0.03).toFixed(2)));
      }

      const destCoords =
        customerCoordinates &&
        typeof customerCoordinates.lat === 'number' &&
        typeof customerCoordinates.lng === 'number'
          ? { lat: customerCoordinates.lat, lng: customerCoordinates.lng, label: validZone }
          : { lat: zoneMeta.lat, lng: zoneMeta.lng, label: validZone };

      const orderNumber = `GG-${1001 + db.orders.length}`;
      const nowIso = new Date().toISOString();

      const order: OrderRecord = {
        id: `ord-${crypto.randomUUID().slice(0, 8)}`,
        orderNumber,
        customerId: auth.userId,
        customerName: auth.name,
        customerPhone: phone ? String(phone).trim() : customerUser?.phone || '0300-0000000',
        items: builtItems,
        subtotalPkr,
        discountPkr,
        deliveryFeePkr,
        totalPkr,
        totalCostPkr,
        promoCode: appliedPromo,
        loyaltyPointsUsed: loyaltyUsed,
        loyaltyPointsEarned,
        paymentMethod: validPayment,
        paymentStatus: validPayment === 'cash_on_delivery' ? 'pending_cod' : 'paid',
        status: 'placed',
        assignedEmployeeId: assignedBarista?.id,
        assignedEmployeeName: assignedBarista?.name,
        delivery: {
          dispatchHub: DISPATCH_HUB,
          destination: destCoords,
          cityZone: validZone,
          address: String(address).trim(),
          locationSharingEnabled: false,
          routeProgress: 0,
          distanceKm: zoneMeta.distanceKm,
          estimatedMinutes: zoneMeta.etaMins,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
        isDemoData: false,
      };

      db.orders.unshift(order);

      if (order.paymentStatus === 'paid') {
        const tx: FinancialTransaction = {
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          type: 'revenue',
          category: 'Order Sales',
          description: `Order ${orderNumber} (${validPayment === 'online_card' ? 'Card' : 'Raast Wallet'})`,
          amountPkr: totalPkr,
          direction: 'inflow',
          orderId: order.id,
          date: nowIso,
          isDemoData: false,
        };
        db.transactions.unshift(tx);
      }

      return order;
    });

    broadcastEvent('order:created', newOrder);
    broadcastEvent('inventory:updated', getDb().inventory);
    res.status(201).json({ order: newOrder });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
  }
});

app.post('/api/orders/:id/cancel-request', requireAuth, (req: AuthenticatedRequest, res) => {
  const auth = req.authUser!;
  const { reason } = req.body ?? {};
  try {
    const updated = mutateDb((db) => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) throw new Error('NOT_FOUND');
      if (auth.role === 'customer' && order.customerId !== auth.userId) throw new Error('FORBIDDEN');
      if (order.status === 'delivered' || order.status === 'cancelled') {
        throw new Error('CANNOT_CANCEL');
      }

      order.cancellationRequested = true;
      order.cancellationReason = reason ? String(reason).trim() : 'Customer requested cancellation';
      order.updatedAt = new Date().toISOString();

      // If still 'placed', auto-cancel immediately for smooth customer UX
      if (order.status === 'placed') {
        order.status = 'cancelled';
        if (order.paymentStatus === 'paid') {
          order.paymentStatus = 'refunded';
          db.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            type: 'refund',
            category: 'Order Refund',
            description: `Refund for cancelled order ${order.orderNumber}`,
            amountPkr: order.totalPkr,
            direction: 'outflow',
            orderId: order.id,
            date: order.updatedAt,
            isDemoData: false,
          });
        }
        const emp = db.employees.find((e) => e.id === order.assignedEmployeeId);
        if (emp) {
          emp.ordersPending = Math.max(0, emp.ordersPending - 1);
          emp.ordersCancelled += 1;
        }
      }
      return order;
    });

    broadcastEvent('order:updated', updated);
    res.json({ order: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') res.status(404).json({ error: 'Order not found.' });
    else if (msg === 'FORBIDDEN') res.status(403).json({ error: 'Not authorized for this order.' });
    else if (msg === 'CANNOT_CANCEL') res.status(400).json({ error: 'Order is already delivered or cancelled.' });
    else res.status(500).json({ error: 'Failed to process cancellation request.' });
  }
});

// ---------- REVIEWS & SUGGESTIONS ----------
app.post('/api/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
  const auth = req.authUser!;
  const { orderId, drinkName, rating, comment, type } = req.body ?? {};
  if (!comment || String(comment).trim().length < 3) {
    res.status(400).json({ error: 'Please write a short comment or suggestion.' });
    return;
  }

  const review = mutateDb((db) => {
    const entry: CustomerReview = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      orderId: orderId ? String(orderId) : undefined,
      customerId: auth.userId,
      customerName: auth.name,
      drinkName: drinkName ? String(drinkName) : 'General Experience',
      rating: Math.max(1, Math.min(5, Number(rating) || 5)),
      comment: String(comment).trim(),
      type: type === 'complaint' || type === 'suggestion' ? type : 'review',
      status: 'open',
      createdAt: new Date().toISOString(),
      isDemoData: false,
    };
    db.reviews.unshift(entry);
    return entry;
  });

  broadcastEvent('review:created', review);
  res.status(201).json({ review });
});

// ---------- OPERATIONS & STAFF ORDER MANAGEMENT ----------
app.get('/api/staff/orders', requireAuth, requireRoles(STAFF_ROLES), (_req, res) => {
  const db = getDb();
  res.json({
    orders: [...db.orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    riders: db.riders,
  });
});

app.patch('/api/staff/orders/:id/status', requireAuth, requireRoles(STAFF_ROLES), (req: AuthenticatedRequest, res) => {
  const { status, riderId, isDelayed, completionNote } = req.body ?? {};
  const validStatuses: OrderStatus[] = [
    'placed',
    'confirmed',
    'brewing',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'rejected',
  ];

  try {
    const updated = mutateDb((db) => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) throw new Error('NOT_FOUND');

      const prevStatus = order.status;
      if (status && validStatuses.includes(status)) {
        order.status = status;
      }

      if (typeof isDelayed === 'boolean') {
        order.delivery.isDelayed = isDelayed;
      }

      if (riderId) {
        const rider = db.riders.find((r) => r.id === riderId);
        if (rider) {
          order.delivery.riderId = rider.id;
          order.delivery.riderName = rider.name;
          order.delivery.riderLocation = rider.currentLocation;
          order.delivery.locationSharingEnabled = rider.locationSharingEnabled;
          rider.status = 'on_delivery';
          rider.activeOrderId = order.id;
        }
      }

      if (order.status === 'out_for_delivery' && order.delivery.routeProgress === 0) {
        order.delivery.routeProgress = 20;
      }

      if (order.status === 'delivered' && prevStatus !== 'delivered') {
        order.delivery.routeProgress = 100;
        order.delivery.riderLocation = { ...order.delivery.destination };
        order.delivery.deliveredAt = new Date().toISOString();
        order.delivery.actualMinutes = Math.max(
          10,
          Math.round((Date.now() - new Date(order.createdAt).getTime()) / 60000) || order.delivery.estimatedMinutes
        );
        if (completionNote) {
          order.delivery.completionNote = String(completionNote).trim();
        }
        if (order.paymentMethod === 'cash_on_delivery' && order.paymentStatus === 'pending_cod') {
          order.paymentStatus = 'paid';
          db.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            type: 'revenue',
            category: 'Order Sales (COD)',
            description: `COD Collected for Order ${order.orderNumber}`,
            amountPkr: order.totalPkr,
            direction: 'inflow',
            orderId: order.id,
            date: new Date().toISOString(),
            isDemoData: false,
          });
        }

        const emp = db.employees.find((e) => e.id === order.assignedEmployeeId);
        if (emp) {
          emp.ordersPending = Math.max(0, emp.ordersPending - 1);
          emp.ordersCompleted += 1;
        }
        const rider = db.riders.find((r) => r.id === order.delivery.riderId);
        if (rider) {
          rider.status = 'available';
          rider.activeOrderId = undefined;
          rider.deliveriesCompleted += 1;
        }
      } else if ((order.status === 'cancelled' || order.status === 'rejected') && prevStatus !== order.status) {
        if (order.paymentStatus === 'paid') {
          order.paymentStatus = 'refunded';
          db.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            type: 'refund',
            category: 'Order Refund',
            description: `Refund for ${order.status} order ${order.orderNumber}`,
            amountPkr: order.totalPkr,
            direction: 'outflow',
            orderId: order.id,
            date: new Date().toISOString(),
            isDemoData: false,
          });
        }
        const emp = db.employees.find((e) => e.id === order.assignedEmployeeId);
        if (emp) {
          emp.ordersPending = Math.max(0, emp.ordersPending - 1);
          if (order.status === 'rejected') emp.ordersRejected += 1;
          else emp.ordersCancelled += 1;
        }
      }

      order.updatedAt = new Date().toISOString();
      return order;
    });

    broadcastEvent('order:updated', updated);
    res.json({ order: updated });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

// ---------- RIDER LIVE ROUTE & GPS LOCATION SHARING ----------
app.post('/api/riders/:id/location', requireAuth, requireRoles(['rider', 'owner', 'general_manager', 'operations_manager', 'supervisor']), (req, res) => {
  const { lat, lng, locationSharingEnabled, routeProgress, orderId } = req.body ?? {};
  try {
    const result = mutateDb((db) => {
      const rider = db.riders.find((r) => r.id === req.params.id);
      if (!rider) throw new Error('RIDER_NOT_FOUND');

      if (typeof locationSharingEnabled === 'boolean') {
        rider.locationSharingEnabled = locationSharingEnabled;
      }

      const targetOrder = db.orders.find((o) => o.id === (orderId || rider.activeOrderId));
      let nextLat = typeof lat === 'number' ? lat : rider.currentLocation.lat;
      let nextLng = typeof lng === 'number' ? lng : rider.currentLocation.lng;

      if (targetOrder && typeof routeProgress === 'number') {
        const clamped = Math.max(0, Math.min(100, routeProgress));
        targetOrder.delivery.routeProgress = clamped;
        const hub = targetOrder.delivery.dispatchHub;
        const dest = targetOrder.delivery.destination;
        // Interpolate smoothly along route if explicit lat/lng wasn't provided by GPS
        if (typeof lat !== 'number' || typeof lng !== 'number') {
          const t = clamped / 100;
          nextLat = Number((hub.lat + (dest.lat - hub.lat) * t).toFixed(5));
          nextLng = Number((hub.lng + (dest.lng - hub.lng) * t).toFixed(5));
        }
        targetOrder.delivery.riderLocation = {
          lat: nextLat,
          lng: nextLng,
          label: `${rider.name} (En Route)`,
        };
        targetOrder.delivery.locationSharingEnabled = rider.locationSharingEnabled;
        targetOrder.delivery.estimatedMinutes = Math.max(1, Math.round(((100 - clamped) / 100) * 24));
        targetOrder.updatedAt = new Date().toISOString();
      }

      rider.currentLocation = {
        lat: nextLat,
        lng: nextLng,
        label: rider.locationSharingEnabled ? 'Live GPS Active' : 'Location Sharing Paused',
      };

      return { rider, order: targetOrder };
    });

    broadcastEvent('rider:location', result);
    if (result.order) {
      broadcastEvent('order:updated', result.order);
    }
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Rider update failed.' });
  }
});

// ---------- EXECUTIVE & DEPARTMENT DASHBOARDS ----------
app.get('/api/dashboard/showcase', (_req, res) => {
  const db = getDb();
  const kpis = computeDashboardKPIs(db);
  const analytics = computeBusinessAnalytics(db, kpis);

  res.json({
    kpis,
    ...analytics,
    employees: db.employees.map(({ email: _omitEmail, ...safeEmp }) => safeEmp),
    riders: db.riders,
    inventory: db.inventory,
    campaigns: db.campaigns,
    reviews: db.reviews,
  });
});

app.get('/api/dashboard/overview', requireAuth, requireRoles(MANAGEMENT_ROLES), (_req, res) => {
  const db = getDb();
  const kpis = computeDashboardKPIs(db);
  const analytics = computeBusinessAnalytics(db, kpis);

  res.json({
    kpis,
    ...analytics,
    employees: db.employees,
    riders: db.riders,
    inventory: db.inventory,
    suppliers: db.suppliers,
    transactions: db.transactions,
    campaigns: db.campaigns,
    reviews: db.reviews,
    orders: db.orders,
  });
});

// HR endpoints
app.patch('/api/hr/employees/:id', requireAuth, requireRoles(['owner', 'general_manager', 'hr_manager']), (req, res) => {
  const { attendanceStatus, supervisorId } = req.body ?? {};
  const updated = mutateDb((db) => {
    const emp = db.employees.find((e) => e.id === req.params.id);
    if (!emp) return null;
    if (attendanceStatus) emp.attendanceStatus = attendanceStatus;
    if (supervisorId) {
      const sup = db.employees.find((s) => s.id === supervisorId);
      if (sup) {
        emp.supervisorId = sup.id;
        emp.supervisorName = sup.name;
      }
    }
    return emp;
  });
  if (!updated) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  broadcastEvent('employee:updated', updated);
  res.json({ employee: updated });
});

app.post('/api/hr/employees', requireAuth, requireRoles(['owner', 'general_manager', 'hr_manager']), (req, res) => {
  const { name, email, role, department, shiftHours, monthlySalaryPkr, supervisorId } = req.body ?? {};
  if (!name || !email || !role) {
    res.status(400).json({ error: 'Name, email, and role are required.' });
    return;
  }
  const created = mutateDb((db) => {
    const sup = db.employees.find((s) => s.id === supervisorId);
    const emp: EmployeeRecord = {
      id: `emp-${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      role: role as UserRole,
      department: department || 'Barista',
      supervisorId: sup?.id,
      supervisorName: sup?.name,
      attendanceStatus: 'on_shift',
      shiftHours: shiftHours || '12:00 - 21:00',
      monthlySalaryPkr: Number(monthlySalaryPkr) || 60000,
      ordersTaken: 0,
      ordersCompleted: 0,
      ordersCancelled: 0,
      ordersRejected: 0,
      ordersPending: 0,
      orderAccuracyPct: 100,
      avgHandlingMinutes: 3.5,
      customerRating: 5.0,
      isDemoData: false,
    };
    db.employees.push(emp);
    return emp;
  });
  broadcastEvent('employee:updated', created);
  res.status(201).json({ employee: created });
});

// Inventory endpoints
app.post('/api/inventory/:id/restock', requireAuth, requireRoles(['owner', 'general_manager', 'operations_manager', 'supervisor']), (req, res) => {
  const { quantity, wastageDelta } = req.body ?? {};
  const result = mutateDb((db) => {
    const item = db.inventory.find((i) => i.id === req.params.id);
    if (!item) return null;
    if (typeof quantity === 'number' && quantity > 0) {
      item.currentStock = Number((item.currentStock + quantity).toFixed(2));
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        type: 'cogs',
        category: 'Inventory Restock',
        description: `Restocked ${quantity} ${item.unit} of ${item.name}`,
        amountPkr: Math.round(quantity * item.unitCostPkr),
        direction: 'outflow',
        date: new Date().toISOString(),
        isDemoData: false,
      });
    }
    if (typeof wastageDelta === 'number' && wastageDelta > 0) {
      item.currentStock = Math.max(0, Number((item.currentStock - wastageDelta).toFixed(2)));
      item.weeklyWastage = Number((item.weeklyWastage + wastageDelta).toFixed(2));
    }
    return item;
  });
  if (!result) {
    res.status(404).json({ error: 'Inventory item not found.' });
    return;
  }
  broadcastEvent('inventory:updated', getDb().inventory);
  res.json({ item: result });
});

// Finance endpoint (log manual expense)
app.post('/api/finance/transactions', requireAuth, requireRoles(['owner', 'general_manager', 'finance_manager']), (req, res) => {
  const { type, category, description, amountPkr, direction } = req.body ?? {};
  if (!description || !amountPkr) {
    res.status(400).json({ error: 'Description and PKR amount are required.' });
    return;
  }
  const tx = mutateDb((db) => {
    const entry: FinancialTransaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      type: type || 'logistics',
      category: category || 'Operating Expense',
      description: String(description).trim(),
      amountPkr: Math.abs(Number(amountPkr)),
      direction: direction === 'inflow' ? 'inflow' : 'outflow',
      date: new Date().toISOString(),
      isDemoData: false,
    };
    db.transactions.unshift(entry);
    return entry;
  });
  res.status(201).json({ transaction: tx });
});

// Marketing endpoints
app.post('/api/marketing/campaigns', requireAuth, requireRoles(['owner', 'general_manager', 'marketing_manager']), (req, res) => {
  const { name, promoCode, discountPct, minOrderPkr, channel, spendPkr } = req.body ?? {};
  if (!name || !promoCode || !discountPct) {
    res.status(400).json({ error: 'Campaign name, promo code, and discount % are required.' });
    return;
  }
  const campaign = mutateDb((db) => {
    const entry: MarketingCampaign = {
      id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      promoCode: String(promoCode).trim().toUpperCase(),
      discountPct: Math.min(60, Math.max(5, Number(discountPct))),
      minOrderPkr: Number(minOrderPkr) || 800,
      channel: channel || 'Instagram & TikTok',
      status: 'active',
      spendPkr: Number(spendPkr) || 5000,
      acquisitions: 0,
      redemptions: 0,
      revenueGeneratedPkr: 0,
      isDemoData: false,
    };
    db.campaigns.unshift(entry);
    return entry;
  });
  broadcastEvent('campaign:updated', campaign);
  res.status(201).json({ campaign });
});

app.patch('/api/marketing/campaigns/:id', requireAuth, requireRoles(['owner', 'general_manager', 'marketing_manager']), (req, res) => {
  const { status } = req.body ?? {};
  const updated = mutateDb((db) => {
    const cmp = db.campaigns.find((c) => c.id === req.params.id);
    if (!cmp) return null;
    if (status === 'active' || status === 'paused' || status === 'ended') {
      cmp.status = status;
    }
    return cmp;
  });
  if (!updated) {
    res.status(404).json({ error: 'Campaign not found.' });
    return;
  }
  broadcastEvent('campaign:updated', updated);
  res.json({ campaign: updated });
});

// Consumer review status update
app.patch('/api/consumer/reviews/:id', requireAuth, requireRoles(MANAGEMENT_ROLES), (req, res) => {
  const { status } = req.body ?? {};
  const updated = mutateDb((db) => {
    const rev = db.reviews.find((r) => r.id === req.params.id);
    if (!rev) return null;
    if (status === 'open' || status === 'acknowledged' || status === 'resolved') {
      rev.status = status;
    }
    return rev;
  });
  if (!updated) {
    res.status(404).json({ error: 'Feedback entry not found.' });
    return;
  }
  res.json({ review: updated });
});

// ---------- GEMINI AI ROUTES (SERVER-SIDE ONLY) ----------
app.post('/api/ai/barista', async (req, res) => {
  const { message, history, dietaryProfile } = req.body ?? {};
  if (!message) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }
  try {
    const result = await runRobotBaristaChat({
      message: String(message),
      history: Array.isArray(history) ? history : [],
      dietaryProfile,
      db: getDb(),
    });
    res.json(result);
  } catch (err) {
    console.error('AI Barista error:', err);
    res.status(503).json({
      error: err instanceof Error ? err.message : 'AI Robot Barista is temporarily unavailable.',
    });
  }
});

app.post('/api/ai/health-assistant', async (req, res) => {
  const { dietaryProfile, healthConcerns, goalQuery } = req.body ?? {};
  try {
    const result = await runHealthAssistant({
      dietaryProfile: dietaryProfile || { preferences: [], allergies: [] },
      healthConcerns: Array.isArray(healthConcerns) ? healthConcerns : [],
      goalQuery: String(goalQuery || ''),
      db: getDb(),
    });
    res.json(result);
  } catch (err) {
    console.error('AI Health Assistant error:', err);
    res.status(503).json({
      error: err instanceof Error ? err.message : 'AI Health Assistant is temporarily unavailable.',
    });
  }
});

app.post('/api/ai/business-assistant', requireAuth, requireRoles(MANAGEMENT_ROLES), async (req, res) => {
  const { question } = req.body ?? {};
  if (!question) {
    res.status(400).json({ error: 'Question is required.' });
    return;
  }
  try {
    const result = await runBusinessAssistant({
      question: String(question),
      db: getDb(),
    });
    res.json(result);
  } catch (err) {
    console.error('AI Business Assistant error:', err);
    res.status(503).json({
      error: err instanceof Error ? err.message : 'AI Business Assistant is temporarily unavailable.',
    });
  }
});

app.post('/api/ai/forecast', requireAuth, requireRoles(MANAGEMENT_ROLES), async (_req, res) => {
  try {
    const forecast = await runDemandForecast(getDb());
    res.json({ forecast });
  } catch (err) {
    console.error('AI Forecast error:', err);
    res.status(503).json({
      error: err instanceof Error ? err.message : 'AI Demand Forecasting is temporarily unavailable.',
    });
  }
});

// ---------- VITE / STATIC SERVING ----------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Gulp & Giggle server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
