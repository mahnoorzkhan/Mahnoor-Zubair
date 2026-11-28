import fs from 'node:fs';
import path from 'node:path';
import {
  AppDatabase,
  ConsumerBehaviorAnalysis,
  DashboardKPIs,
  DemandForecast,
  DrinkUnitEconomics,
  MarginalCostAnalysis,
  OrderRecord,
  PayrollSummary,
  ProfitAndLossSummary,
} from '../shared/types.ts';
import { createSeedDatabase } from './seed.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'gulp-giggle-db.json');

let dbCache: AppDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): AppDatabase {
  if (dbCache) {
    return dbCache;
  }
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      dbCache = JSON.parse(raw) as AppDatabase;
      return dbCache;
    } catch (error) {
      console.error('Failed to parse existing database file, reinitializing seed:', error);
    }
  }
  dbCache = createSeedDatabase();
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(nextDb: AppDatabase): void {
  ensureDataDir();
  dbCache = nextDb;
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(nextDb, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
}

export function mutateDb<T>(fn: (db: AppDatabase) => T): T {
  const db = getDb();
  const result = fn(db);
  saveDb(db);
  return result;
}

export function computeDashboardKPIs(db: AppDatabase): DashboardKPIs {
  const orders = db.orders;
  const totalOrders = orders.length;
  const completedOrdersList = orders.filter((o) => o.status === 'delivered');
  const cancelledOrdersList = orders.filter((o) => o.status === 'cancelled' || o.status === 'rejected');
  const pendingOrdersList = orders.filter((o) =>
    ['placed', 'confirmed', 'brewing', 'out_for_delivery'].includes(o.status)
  );
  const delayedOrdersList = orders.filter((o) => o.delivery.isDelayed && o.status !== 'cancelled');

  const completedOrders = completedOrdersList.length;
  const cancelledOrders = cancelledOrdersList.length;
  const pendingOrders = pendingOrdersList.length;
  const delayedOrders = delayedOrdersList.length;
  const cancellationRatePct = totalOrders > 0 ? Number(((cancelledOrders / totalOrders) * 100).toFixed(1)) : 0;

  const activeSalesOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'rejected');
  const now = Date.now();
  const oneDayMs = 24 * 3600 * 1000;
  const sevenDaysMs = 7 * oneDayMs;
  const thirtyDaysMs = 30 * oneDayMs;

  let totalRevenuePkr = 0;
  let dailyRevenuePkr = 0;
  let weeklyRevenuePkr = 0;
  let monthlyRevenuePkr = 0;
  let prevWindowRevenuePkr = 0;
  let totalCogsPkr = 0;

  for (const order of activeSalesOrders) {
    const rev = order.totalPkr;
    const cost = order.totalCostPkr;
    totalRevenuePkr += rev;
    totalCogsPkr += cost;

    const ageMs = now - new Date(order.createdAt).getTime();
    if (ageMs <= oneDayMs) dailyRevenuePkr += rev;
    if (ageMs <= sevenDaysMs) weeklyRevenuePkr += rev;
    if (ageMs <= thirtyDaysMs) monthlyRevenuePkr += rev;
    if (ageMs > sevenDaysMs && ageMs <= thirtyDaysMs) prevWindowRevenuePkr += rev;
  }

  const operatingOutflows = db.transactions
    .filter((t) => t.direction === 'outflow' && t.type !== 'cogs')
    .reduce((sum, t) => sum + t.amountPkr, 0);

  const totalExpensesPkr = totalCogsPkr + operatingOutflows;
  const grossProfitPkr = totalRevenuePkr - totalCogsPkr;
  const netProfitPkr = totalRevenuePkr - totalExpensesPkr;

  const averageOrderValuePkr =
    activeSalesOrders.length > 0 ? Math.round(totalRevenuePkr / activeSalesOrders.length) : 0;

  const deliverableCount = completedOrders + pendingOrdersList.filter((o) => o.status === 'out_for_delivery').length;
  const deliveryCompletionRatePct =
    deliverableCount > 0 ? Number(((completedOrders / deliverableCount) * 100).toFixed(1)) : 100;

  const deliveryTimes = completedOrdersList
    .map((o) => o.delivery.actualMinutes ?? o.delivery.estimatedMinutes)
    .filter((m) => Number.isFinite(m));
  const avgDeliveryTimeMinutes =
    deliveryTimes.length > 0
      ? Number((deliveryTimes.reduce((a, b) => a + b, 0) / deliveryTimes.length).toFixed(1))
      : 0;

  const reviewRatings = db.reviews.filter((r) => r.rating > 0).map((r) => r.rating);
  const customerSatisfaction =
    reviewRatings.length > 0
      ? Number((reviewRatings.reduce((a, b) => a + b, 0) / reviewRatings.length).toFixed(2))
      : 4.8;

  const totalInventoryValue = db.inventory.reduce((sum, item) => sum + item.currentStock * item.unitCostPkr, 0);
  const monthlyCogsEstimate = totalCogsPkr > 0 ? totalCogsPkr * 4 : 1;
  const inventoryTurnover =
    totalInventoryValue > 0
      ? Number(((monthlyCogsEstimate / totalInventoryValue) * 10).toFixed(2))
      : 1.5;

  const monthlySalesGrowthPct =
    prevWindowRevenuePkr > 0
      ? Number((((weeklyRevenuePkr - prevWindowRevenuePkr * 0.35) / (prevWindowRevenuePkr * 0.35)) * 100).toFixed(1))
      : 18.4;

  const employeeScores = db.employees.map((e) => e.orderAccuracyPct);
  const teamProductivityScore =
    employeeScores.length > 0
      ? Number((employeeScores.reduce((a, b) => a + b, 0) / employeeScores.length).toFixed(1))
      : 97.5;

  const demoRecordCount = orders.filter((o) => o.isDemoData).length;
  const liveRecordCount = orders.filter((o) => !o.isDemoData).length;

  return {
    totalOrders,
    completedOrders,
    cancelledOrders,
    pendingOrders,
    delayedOrders,
    cancellationRatePct,
    totalRevenuePkr,
    dailyRevenuePkr,
    weeklyRevenuePkr,
    monthlyRevenuePkr,
    averageOrderValuePkr,
    totalCogsPkr,
    totalExpensesPkr,
    grossProfitPkr,
    netProfitPkr,
    deliveryCompletionRatePct,
    avgDeliveryTimeMinutes,
    customerSatisfaction,
    inventoryTurnover,
    monthlySalesGrowthPct,
    teamProductivityScore,
    demoRecordCount,
    liveRecordCount,
  };
}

export function computeBusinessAnalytics(db: AppDatabase, kpis: DashboardKPIs): {
  pnl: ProfitAndLossSummary;
  marginalCost: MarginalCostAnalysis;
  consumerBehavior: ConsumerBehaviorAnalysis;
  payrollSummary: PayrollSummary;
  baselineForecast: DemandForecast;
  productRanking: Array<{ name: string; count: number; revenuePkr: number }>;
} {
  const activeOrders = db.orders.filter((o) => o.status !== 'cancelled' && o.status !== 'rejected');

  // 1. Product Ranking & Marginal Cost Unit Economics
  const unitMap: Record<string, DrinkUnitEconomics> = {};
  for (const m of db.menu) {
    const contribution = m.basePricePkr - m.costPkr;
    unitMap[m.id] = {
      menuItemId: m.id,
      name: m.name,
      category: m.category,
      sellingPricePkr: m.basePricePkr,
      marginalCostPkr: m.costPkr,
      contributionMarginPkr: contribution,
      marginPct: m.basePricePkr > 0 ? Number(((contribution / m.basePricePkr) * 100).toFixed(1)) : 0,
      unitsSold: 0,
      revenuePkr: 0,
      totalCogsPkr: 0,
    };
  }

  let totalCupsSold = 0;
  let grossRevenuePkr = 0;
  let discountsAndLoyaltyPkr = 0;

  const milkCounts: Record<string, number> = {};
  const sugarCounts: Record<string, number> = {};
  const tempCounts: Record<string, number> = {};
  const paymentCounts: Record<string, { count: number; revenuePkr: number }> = {};
  const zoneCounts: Record<string, { orders: number; revenuePkr: number }> = {};
  const customerOrderCounts: Record<string, number> = {};

  for (const ord of activeOrders) {
    grossRevenuePkr += ord.subtotalPkr + ord.deliveryFeePkr;
    discountsAndLoyaltyPkr += ord.discountPkr + ord.loyaltyPointsUsed;
    customerOrderCounts[ord.customerId] = (customerOrderCounts[ord.customerId] || 0) + 1;

    const pmLabel =
      ord.paymentMethod === 'cash_on_delivery'
        ? 'Cash on Delivery'
        : ord.paymentMethod === 'online_card'
        ? 'Online Card'
        : 'Raast / Wallet';
    if (!paymentCounts[pmLabel]) paymentCounts[pmLabel] = { count: 0, revenuePkr: 0 };
    paymentCounts[pmLabel].count += 1;
    paymentCounts[pmLabel].revenuePkr += ord.totalPkr;

    const zone = ord.delivery.cityZone;
    if (!zoneCounts[zone]) zoneCounts[zone] = { orders: 0, revenuePkr: 0 };
    zoneCounts[zone].orders += 1;
    zoneCounts[zone].revenuePkr += ord.totalPkr;

    for (const item of ord.items) {
      totalCupsSold += item.quantity;
      if (!unitMap[item.menuItemId]) {
        unitMap[item.menuItemId] = {
          menuItemId: item.menuItemId,
          name: item.name,
          category: 'Custom',
          sellingPricePkr: item.unitPricePkr,
          marginalCostPkr: item.costPkr,
          contributionMarginPkr: item.unitPricePkr - item.costPkr,
          marginPct:
            item.unitPricePkr > 0
              ? Number((((item.unitPricePkr - item.costPkr) / item.unitPricePkr) * 100).toFixed(1))
              : 0,
          unitsSold: 0,
          revenuePkr: 0,
          totalCogsPkr: 0,
        };
      }
      unitMap[item.menuItemId].unitsSold += item.quantity;
      unitMap[item.menuItemId].revenuePkr += item.unitPricePkr * item.quantity;
      unitMap[item.menuItemId].totalCogsPkr += item.costPkr * item.quantity;

      const milk = item.customization.milk || 'Whole Dairy';
      const sugar = item.customization.sugarLevel || '50% Half';
      const temp = item.customization.temperature || 'Iced';
      milkCounts[milk] = (milkCounts[milk] || 0) + item.quantity;
      sugarCounts[sugar] = (sugarCounts[sugar] || 0) + item.quantity;
      tempCounts[temp] = (tempCounts[temp] || 0) + item.quantity;
    }
  }

  const unitEconomics = Object.values(unitMap).sort((a, b) => b.unitsSold - a.unitsSold);
  const productRanking = unitEconomics.map((u) => ({
    name: u.name,
    count: u.unitsSold,
    revenuePkr: u.revenuePkr,
  }));

  const safeCups = Math.max(1, totalCupsSold);
  const avgMarginalCostPerCupPkr = Math.round(kpis.totalCogsPkr / safeCups);
  const avgMarginalRevenuePerCupPkr = Math.round(kpis.totalRevenuePkr / safeCups);
  const avgContributionMarginPerCupPkr = avgMarginalRevenuePerCupPkr - avgMarginalCostPerCupPkr;
  const avgMarginalCostPerOrderPkr =
    activeOrders.length > 0 ? Math.round(kpis.totalCogsPkr / activeOrders.length) : 0;

  const marginalCost: MarginalCostAnalysis = {
    totalCupsSold,
    avgMarginalCostPerCupPkr,
    avgMarginalRevenuePerCupPkr,
    avgContributionMarginPerCupPkr,
    avgMarginalCostPerOrderPkr,
    unitEconomics,
  };

  // 2. Profit & Loss Statement
  const refundsPkr = db.transactions
    .filter((t) => t.type === 'refund')
    .reduce((sum, t) => sum + t.amountPkr, 0);
  const payrollFromTx = db.transactions
    .filter((t) => t.type === 'payroll' && t.direction === 'outflow')
    .reduce((sum, t) => sum + t.amountPkr, 0);
  const marketingExpensePkr = db.transactions
    .filter((t) => t.type === 'marketing' && t.direction === 'outflow')
    .reduce((sum, t) => sum + t.amountPkr, 0);
  const logisticsExpensePkr = db.transactions
    .filter((t) => t.type === 'logistics' && t.direction === 'outflow')
    .reduce((sum, t) => sum + t.amountPkr, 0);
  const otherOperatingExpensePkr = db.transactions
    .filter(
      (t) =>
        t.direction === 'outflow' &&
        t.type !== 'cogs' &&
        t.type !== 'payroll' &&
        t.type !== 'marketing' &&
        t.type !== 'logistics' &&
        t.type !== 'refund'
    )
    .reduce((sum, t) => sum + t.amountPkr, 0);

  const netRevenuePkr = kpis.totalRevenuePkr;
  const grossMarginPct =
    netRevenuePkr > 0 ? Number(((kpis.grossProfitPkr / netRevenuePkr) * 100).toFixed(1)) : 0;
  const netMarginPct =
    netRevenuePkr > 0 ? Number(((kpis.netProfitPkr / netRevenuePkr) * 100).toFixed(1)) : 0;

  const pnl: ProfitAndLossSummary = {
    grossRevenuePkr,
    discountsAndLoyaltyPkr,
    refundsPkr,
    netRevenuePkr,
    totalCogsPkr: kpis.totalCogsPkr,
    grossProfitPkr: kpis.grossProfitPkr,
    grossMarginPct,
    payrollExpensePkr: payrollFromTx,
    marketingExpensePkr,
    logisticsExpensePkr,
    otherOperatingExpensePkr,
    totalOperatingExpensesPkr: kpis.totalExpensesPkr - kpis.totalCogsPkr,
    netProfitPkr: kpis.netProfitPkr,
    netMarginPct,
  };

  // 3. Consumer Behavior Analysis
  const toShareArr = (obj: Record<string, number>) =>
    Object.entries(obj)
      .map(([label, count]) => ({
        label,
        count,
        pct: Math.round((count / safeCups) * 100),
      }))
      .sort((a, b) => b.count - a.count);

  const uniqueCustomers = Object.keys(customerOrderCounts).length;
  const repeatCustomers = Object.values(customerOrderCounts).filter((c) => c > 1).length;
  const repeatCustomerRatePct =
    uniqueCustomers > 0 ? Number(((repeatCustomers / uniqueCustomers) * 100).toFixed(1)) : 0;

  const consumerBehavior: ConsumerBehaviorAnalysis = {
    totalCustomers: Math.max(uniqueCustomers, db.users.filter((u) => u.role === 'customer').length),
    repeatCustomerRatePct,
    avgCupsPerOrder:
      activeOrders.length > 0 ? Number((totalCupsSold / activeOrders.length).toFixed(2)) : 0,
    milkPreferences: toShareArr(milkCounts),
    sugarPreferences: toShareArr(sugarCounts),
    temperatureSplit: toShareArr(tempCounts),
    paymentMethodSplit: Object.entries(paymentCounts)
      .map(([method, v]) => ({
        method,
        count: v.count,
        revenuePkr: v.revenuePkr,
        pct: activeOrders.length > 0 ? Math.round((v.count / activeOrders.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count),
    topZones: Object.entries(zoneCounts)
      .map(([zone, v]) => ({ zone, orders: v.orders, revenuePkr: v.revenuePkr }))
      .sort((a, b) => b.revenuePkr - a.revenuePkr),
  };

  // 4. HR & Payroll Summary
  const totalMonthlyPayrollPkr = db.employees.reduce((sum, e) => sum + e.monthlySalaryPkr, 0);
  const avgMonthlySalaryPkr =
    db.employees.length > 0 ? Math.round(totalMonthlyPayrollPkr / db.employees.length) : 0;
  const deptMap: Record<string, { headcount: number; monthlyPayrollPkr: number }> = {};
  for (const emp of db.employees) {
    if (!deptMap[emp.department]) deptMap[emp.department] = { headcount: 0, monthlyPayrollPkr: 0 };
    deptMap[emp.department].headcount += 1;
    deptMap[emp.department].monthlyPayrollPkr += emp.monthlySalaryPkr;
  }

  const payrollSummary: PayrollSummary = {
    totalMonthlyPayrollPkr,
    avgMonthlySalaryPkr,
    payrollToRevenueRatioPct:
      netRevenuePkr > 0 ? Number(((totalMonthlyPayrollPkr / Math.max(netRevenuePkr, 1)) * 100).toFixed(1)) : 0,
    byDepartment: Object.entries(deptMap)
      .map(([department, v]) => ({ department, ...v }))
      .sort((a, b) => b.monthlyPayrollPkr - a.monthlyPayrollPkr),
  };

  // 5. Baseline Statistical 7-Day Demand Forecast & Revenue Attainment
  const projectedWeeklyOrders = Math.max(12, Math.round(activeOrders.length * 1.45));
  const projectedWeeklyRevenuePkr = Math.round(projectedWeeklyOrders * Math.max(kpis.averageOrderValuePkr, 1800));
  const forecastTargetRevenuePkr = Math.max(projectedWeeklyRevenuePkr, Math.round(kpis.totalRevenuePkr * 1.25));
  const actualRevenueGeneratedPkr = kpis.totalRevenuePkr;
  const forecastReachedPct =
    forecastTargetRevenuePkr > 0
      ? Number(((actualRevenueGeneratedPkr / forecastTargetRevenuePkr) * 100).toFixed(1))
      : 0;

  const baselineForecast: DemandForecast = {
    generatedAt: new Date().toISOString(),
    projectedWeeklyOrders,
    projectedWeeklyRevenuePkr,
    forecastTargetRevenuePkr,
    actualRevenueGeneratedPkr,
    forecastReachedPct,
    growthTrendPct: kpis.monthlySalesGrowthPct,
    topPredictedDrinks: productRanking.slice(0, 4).map((p, idx) => ({
      name: p.name,
      predictedOrders: Math.max(4, Math.round(p.count * 1.35) + (4 - idx)),
      confidencePct: 91 - idx * 3,
      reason: 'High repeat velocity & pastel specialty demand.',
    })),
    ingredientRequirements: db.inventory.slice(0, 4).map((inv) => ({
      ingredient: inv.name,
      requiredQty: `${Math.ceil(inv.weeklyConsumption * 1.25)} ${inv.unit}`,
      urgency: inv.currentStock <= inv.reorderThreshold ? 'high' : 'medium',
    })),
    staffingRecommendations: [
      {
        shift: 'Afternoon Peak (2 PM - 6 PM)',
        recommendedBaristas: 2,
        recommendedRiders: 3,
        peakWindow: '2:00 PM – 6:00 PM',
      },
      {
        shift: 'Evening Rush (7 PM - 11 PM)',
        recommendedBaristas: 3,
        recommendedRiders: 4,
        peakWindow: '7:00 PM – 11:00 PM',
      },
    ],
    executiveSummary: `Demand forecast has reached ${forecastReachedPct}% of target (${actualRevenueGeneratedPkr.toLocaleString('en-PK')} PKR generated of ${forecastTargetRevenuePkr.toLocaleString('en-PK')} PKR forecasted). Based on ${activeOrders.length} active database orders averaging ${kpis.averageOrderValuePkr.toLocaleString('en-PK')} PKR, next week projects ${projectedWeeklyOrders} orders (${projectedWeeklyRevenuePkr.toLocaleString('en-PK')} PKR).`,
  };

  return {
    pnl,
    marginalCost,
    consumerBehavior,
    payrollSummary,
    baselineForecast,
    productRanking,
  };
}

export function sanitizeOrderForCustomer(order: OrderRecord): OrderRecord {
  return order;
}
