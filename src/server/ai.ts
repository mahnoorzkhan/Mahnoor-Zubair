import { GoogleGenAI, Type } from '@google/genai';
import { AppDatabase, DemandForecast, DietaryProfile } from '../shared/types.ts';
import { computeDashboardKPIs } from './db.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Please set GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function runRobotBaristaChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  dietaryProfile?: DietaryProfile;
  db: AppDatabase;
}) {
  const ai = getAiClient();
  const menuSummary = params.db.menu.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    basePricePkr: m.basePricePkr,
    calories: m.calories,
    sugarGrams: m.sugarGrams,
    caffeineMg: m.caffeineMg,
    allergens: m.allergens,
    dietaryTags: m.dietaryTags,
    ingredients: m.ingredients,
  }));

  const dietaryContext = params.dietaryProfile
    ? `Customer profile -> Age: ${params.dietaryProfile.age ?? 'Not provided'}, Preferences: ${params.dietaryProfile.preferences.join(', ') || 'None'}, Allergies: ${params.dietaryProfile.allergies.join(', ') || 'None'}, Notes: ${params.dietaryProfile.healthNotes || 'None'}.`
    : 'No dietary profile provided yet.';

  const conversationText = params.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'Customer' : 'Mochi-Bot'}: ${h.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${conversationText ? `Recent conversation:\n${conversationText}\n\n` : ''}Customer message: "${params.message}"`,
    config: {
      systemInstruction: `You are Mochi-Bot, the adorable, warm, Korean-inspired pink-unicorn 3D Robot Barista at Gulp & Giggle (an online-only Pakistani beverage studio—we have NO physical café branches).
All prices are in PKR (Pakistani Rupees).
Available Menu (JSON): ${JSON.stringify(menuSummary)}
${dietaryContext}

Help the customer choose, customize (size, milk, sugarLevel, temperature, flavors, toppings), or understand ingredients and allergies. Be cheerful, concise, and helpful!
When recommending or customizing a specific drink from the menu, include a structured suggestedDrink object with the exact menuItemId from the menu above.
Customization options allowed:
- size: "Regular (350ml)" | "Large (500ml)" | "Cloud Bottle (750ml)"
- temperature: "Iced" | "Hot" | "Extra Ice" | "Warm"
- sugarLevel: "0% Unsweetened" | "25% Light" | "50% Half" | "75% Standard" | "100% Sweet"
- milk: "Whole Dairy" | "Oat Milk" | "Almond Milk" | "Soy Milk" | "Lactose-Free Milk"
- flavors: array from ["Vanilla Bean", "Rosewater", "Lavender Honey", "Hazelnut", "Salted Caramel"]
- toppings: array from ["Pink Cloud Foam", "Brown Sugar Boba", "Whipped Cream", "Crushed Pistachio", "Marshmallow Fluff", "Jelly Poppers"]`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: 'Friendly conversational reply from Mochi-Bot in 2-4 sentences.',
          },
          mood: {
            type: Type.STRING,
            description: 'Barista 3D mood: happy, thinking, or waving.',
          },
          suggestedDrink: {
            type: Type.OBJECT,
            properties: {
              menuItemId: { type: Type.STRING },
              size: { type: Type.STRING },
              temperature: { type: Type.STRING },
              sugarLevel: { type: Type.STRING },
              milk: { type: Type.STRING },
              flavors: { type: Type.ARRAY, items: { type: Type.STRING } },
              toppings: { type: Type.ARRAY, items: { type: Type.STRING } },
              reason: { type: Type.STRING },
            },
          },
        },
        required: ['reply', 'mood'],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

export async function runHealthAssistant(params: {
  dietaryProfile: DietaryProfile;
  healthConcerns?: string[];
  goalQuery: string;
  db: AppDatabase;
}) {
  const ai = getAiClient();
  const menuNutrition = params.db.menu.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    basePricePkr: m.basePricePkr,
    calories: m.calories,
    sugarGrams: m.sugarGrams,
    caffeineMg: m.caffeineMg,
    proteinGrams: m.proteinGrams,
    allergens: m.allergens,
    dietaryTags: m.dietaryTags,
    ingredients: m.ingredients,
  }));

  const concernsList = Array.isArray(params.healthConcerns) ? params.healthConcerns : [];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Act as a thoughtful AI Nutritionist for Gulp & Giggle. Analyze this customer's voluntarily shared health concerns, allergies, and dietary profile, then recommend safe, tailored beverages with exact milk and sugar customizations from our menu.
Profile: Age ${params.dietaryProfile.age ?? 'Unspecified'}, Preferences: ${params.dietaryProfile.preferences.join(', ') || 'None'}, Allergies: ${params.dietaryProfile.allergies.join(', ') || 'None'}, Profile Notes: ${params.dietaryProfile.healthNotes || 'None'}.
Selected Health Concerns: ${concernsList.join(', ') || 'General wellness'}
Customer Question / Health Concern: "${params.goalQuery || 'Suggest my best nutritionist-approved drink matches'}"
Menu: ${JSON.stringify(menuNutrition)}`,
    config: {
      systemInstruction: `You are the Gulp & Giggle AI Nutritionist & Wellness Consultant.
Carefully evaluate customer health concerns (e.g., blood sugar / low glycemic, lactose intolerance, dairy/nut/soy/gluten allergies, caffeine sensitivity, PCOS, pregnancy low-caffeine, calorie awareness, or acid reflux) against our exact menu ingredients, allergens, sugar, caffeine, protein, and calories.
Recommend specific safe customizations (milk: "Oat Milk" | "Almond Milk" | "Soy Milk" | "Lactose-Free Milk" | "Whole Dairy"; sugarLevel: "0% Unsweetened" | "25% Light" | "50% Half" | "75% Standard" | "100% Sweet") and note ingredients or toppings to avoid.
NEVER diagnose or prescribe medical treatments. ALWAYS include a clear medical disclaimer reminding the customer to consult a licensed physician or registered dietitian for medical conditions or severe allergies.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          cautionNotes: { type: Type.STRING },
          medicalDisclaimer: { type: Type.STRING },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                menuItemId: { type: Type.STRING },
                drinkName: { type: Type.STRING },
                recommendedMilk: { type: Type.STRING },
                recommendedSugar: { type: Type.STRING },
                nutritionSummary: { type: Type.STRING },
                whyItFits: { type: Type.STRING },
              },
              required: ['menuItemId', 'drinkName', 'recommendedMilk', 'recommendedSugar', 'nutritionSummary', 'whyItFits'],
            },
          },
        },
        required: ['summary', 'medicalDisclaimer', 'recommendations'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}

export async function runBusinessAssistant(params: {
  question: string;
  db: AppDatabase;
}) {
  const ai = getAiClient();
  const kpis = computeDashboardKPIs(params.db);
  const lowStock = params.db.inventory
    .filter((i) => i.currentStock <= i.reorderThreshold)
    .map((i) => ({ name: i.name, current: i.currentStock, threshold: i.reorderThreshold, unit: i.unit }));

  const topEmployees = [...params.db.employees]
    .sort((a, b) => b.ordersCompleted - a.ordersCompleted)
    .slice(0, 5)
    .map((e) => ({
      name: e.name,
      role: e.role,
      completed: e.ordersCompleted,
      accuracyPct: e.orderAccuracyPct,
      rating: e.customerRating,
      avgHandlingMin: e.avgHandlingMinutes,
    }));

  const contextSnapshot = {
    kpis,
    lowStockAlerts: lowStock,
    topEmployees,
    activeCampaigns: params.db.campaigns.map((c) => ({
      name: c.name,
      promoCode: c.promoCode,
      spendPkr: c.spendPkr,
      revenuePkr: c.revenueGeneratedPkr,
      redemptions: c.redemptions,
    })),
    recentFeedback: params.db.reviews.slice(0, 6).map((r) => ({
      drink: r.drinkName,
      rating: r.rating,
      type: r.type,
      comment: r.comment,
    })),
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Executive question: "${params.question}"\n\nLive Business Data Snapshot (PKR): ${JSON.stringify(contextSnapshot)}`,
    config: {
      systemInstruction: `You are the AI Chief Business Analyst for Gulp & Giggle (an online-only Pakistani beverage company using PKR).
Ground every statement in the actual numbers from the Live Business Data Snapshot provided. Note clearly if Demo Mode sample records are included in the snapshot. Be concrete, executive, and actionable.`,
    },
  });

  return {
    answer: response.text ?? 'Unable to generate executive insight right now.',
  };
}

export async function runDemandForecast(db: AppDatabase): Promise<DemandForecast> {
  const ai = getAiClient();
  const kpis = computeDashboardKPIs(db);

  const productCounts: Record<string, number> = {};
  for (const order of db.orders) {
    if (order.status === 'cancelled' || order.status === 'rejected') continue;
    for (const item of order.items) {
      productCounts[item.name] = (productCounts[item.name] || 0) + item.quantity;
    }
  }

  const snapshot = {
    kpis,
    productOrderCounts: productCounts,
    inventory: db.inventory.map((i) => ({
      name: i.name,
      currentStock: i.currentStock,
      weeklyConsumption: i.weeklyConsumption,
      unit: i.unit,
      reorderThreshold: i.reorderThreshold,
    })),
    activeRiders: db.riders.length,
    baristaTeamSize: db.employees.filter((e) => e.department === 'Barista').length,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Generate a realistic 7-day demand forecast based on our database records: ${JSON.stringify(snapshot)}`,
    config: {
      systemInstruction: `You are an AI Operations & Demand Forecasting engine for Gulp & Giggle (online-only cloud beverage studio in Pakistan, currency PKR).
Analyze order velocity, menu item popularity, inventory weekly burn, and staffing to produce a structured 7-day demand forecast.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          projectedWeeklyOrders: { type: Type.INTEGER },
          projectedWeeklyRevenuePkr: { type: Type.INTEGER },
          growthTrendPct: { type: Type.NUMBER },
          executiveSummary: { type: Type.STRING },
          topPredictedDrinks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                predictedOrders: { type: Type.INTEGER },
                confidencePct: { type: Type.INTEGER },
                reason: { type: Type.STRING },
              },
              required: ['name', 'predictedOrders', 'confidencePct', 'reason'],
            },
          },
          ingredientRequirements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                ingredient: { type: Type.STRING },
                requiredQty: { type: Type.STRING },
                urgency: { type: Type.STRING },
              },
              required: ['ingredient', 'requiredQty', 'urgency'],
            },
          },
          staffingRecommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                shift: { type: Type.STRING },
                recommendedBaristas: { type: Type.INTEGER },
                recommendedRiders: { type: Type.INTEGER },
                peakWindow: { type: Type.STRING },
              },
              required: ['shift', 'recommendedBaristas', 'recommendedRiders', 'peakWindow'],
            },
          },
        },
        required: [
          'projectedWeeklyOrders',
          'projectedWeeklyRevenuePkr',
          'growthTrendPct',
          'executiveSummary',
          'topPredictedDrinks',
          'ingredientRequirements',
          'staffingRecommendations',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  return {
    generatedAt: new Date().toISOString(),
    ...parsed,
  } as DemandForecast;
}
