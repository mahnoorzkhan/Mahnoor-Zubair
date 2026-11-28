import React, { useState } from 'react';
import { HeartPulse, Plus, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { DietaryProfile, DrinkCustomization, MenuItem } from '../shared/types.ts';
import { apiFetch, formatPkr } from '../lib/format.ts';
import { BaristaMood } from './RobotBarista3D.tsx';

interface BaristaStudioProps {
  menu: MenuItem[];
  dietaryProfile?: DietaryProfile;
  onMoodChange: (mood: BaristaMood, speech: string) => void;
  onApplySuggestedDrink: (item: MenuItem, custom: Partial<DrinkCustomization>) => void;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  suggestion?: {
    menuItemId: string;
    size?: string;
    temperature?: string;
    sugarLevel?: string;
    milk?: string;
    flavors?: string[];
    toppings?: string[];
    reason?: string;
  };
}

interface NutritionistResult {
  summary: string;
  cautionNotes?: string;
  medicalDisclaimer: string;
  recommendations: Array<{
    menuItemId: string;
    drinkName: string;
    recommendedMilk: string;
    recommendedSugar: string;
    nutritionSummary: string;
    whyItFits: string;
  }>;
}

const HEALTH_CONCERN_TAGS = [
  'Blood Sugar / Low Glycemic',
  'Lactose Intolerant',
  'Caffeine Sensitive',
  'Low Calorie',
  'Nut Allergy',
  'Soy-Free',
  'Pregnancy-Safe Low Caffeine',
  'PCOS-Friendly',
];

export const BaristaStudio: React.FC<BaristaStudioProps> = ({
  menu,
  dietaryProfile,
  onMoodChange,
  onApplySuggestedDrink,
}) => {
  const [activeTool, setActiveTool] = useState<'barista' | 'nutritionist'>('barista');

  // Barista Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: 'Annyeong! I am Mochi-Bot, your Gulp & Giggle Barista. Tell me your mood, favorite flavors, or dietary needs and I will customize a magical drink for you!',
    },
  ]);
  const [input, setInput] = useState('');
  const [baristaLoading, setBaristaLoading] = useState(false);
  const [baristaError, setBaristaError] = useState<string | null>(null);

  // AI Nutritionist State
  const [selectedConcerns, setSelectedConcerns] = useState<string[]>([]);
  const [goalQuery, setGoalQuery] = useState(
    'Recommend gentle, balanced drinks tailored to my health concerns'
  );
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [nutritionResult, setNutritionResult] = useState<NutritionistResult | null>(null);

  const toggleConcern = (tag: string) => {
    setSelectedConcerns((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const sendToBarista = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || baristaLoading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: query }];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setBaristaError(null);
    setBaristaLoading(true);
    onMoodChange('thinking', 'Mixing ideas in my espresso core...');

    try {
      const res = await apiFetch<{
        reply: string;
        mood?: string;
        suggestedDrink?: ChatMessage['suggestion'];
      }>('/api/ai/barista', {
        method: 'POST',
        body: JSON.stringify({
          message: query,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          dietaryProfile,
        }),
      });

      const nextMood: BaristaMood =
        res.mood === 'waving' ? 'waving' : res.suggestedDrink ? 'taking_order' : 'happy';
      onMoodChange(nextMood, res.reply);

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: res.reply,
          suggestion: res.suggestedDrink,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Robot Barista.';
      setBaristaError(msg);
      onMoodChange('idle', 'Oops, check our AI configuration and try again!');
    } finally {
      setBaristaLoading(false);
    }
  };

  const runNutritionist = async (e: React.FormEvent) => {
    e.preventDefault();
    setHealthLoading(true);
    setHealthError(null);
    onMoodChange('thinking', 'Consulting our AI Nutritionist for your health profile...');

    try {
      const data = await apiFetch<NutritionistResult>('/api/ai/health-assistant', {
        method: 'POST',
        body: JSON.stringify({
          dietaryProfile: dietaryProfile || { preferences: [], allergies: [] },
          healthConcerns: selectedConcerns,
          goalQuery,
        }),
      });
      setNutritionResult(data);
      onMoodChange('happy', 'Here are your AI Nutritionist beverage matches!');
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : 'Unable to reach AI Nutritionist.');
      onMoodChange('idle', 'Ready whenever you are!');
    } finally {
      setHealthLoading(false);
    }
  };

  const handleApplySuggestion = (sug: NonNullable<ChatMessage['suggestion']>) => {
    const matched = menu.find((m) => m.id === sug.menuItemId) || menu[0];
    if (!matched) return;
    onApplySuggestedDrink(matched, {
      size: (sug.size as DrinkCustomization['size']) || 'Regular (350ml)',
      temperature: (sug.temperature as DrinkCustomization['temperature']) || 'Iced',
      sugarLevel: (sug.sugarLevel as DrinkCustomization['sugarLevel']) || '50% Half',
      milk: (sug.milk as DrinkCustomization['milk']) || 'Whole Dairy',
      flavors: Array.isArray(sug.flavors) ? sug.flavors : [],
      toppings: Array.isArray(sug.toppings) ? sug.toppings : [],
    });
  };

  return (
    <div className="rounded-3xl border border-[#3B2B2A]/10 bg-white overflow-hidden shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#3B2B2A]/10 bg-gradient-to-r from-[#FFF5F9] to-[#F7F1FC]">
        <div>
          <h3 className="font-display text-lg font-bold text-[#3B2B2A]">
            Interactive AI Barista & AI Nutritionist Studio
          </h3>
          <p className="text-xs text-[#75605E]">
            Conversational drink crafting plus personalized AI Nutritionist recommendations for your health concerns
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3EBF1]">
          <button
            type="button"
            onClick={() => setActiveTool('barista')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTool === 'barista' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E85D88]" />
            <span>AI Robot Barista</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('nutritionist')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              activeTool === 'nutritionist' ? 'bg-white text-[#3B2B2A] shadow-sm' : 'text-[#75605E]'
            }`}
          >
            <HeartPulse className="w-3.5 h-3.5 text-[#8C6BC8]" />
            <span>AI Nutritionist</span>
          </button>
        </div>
      </div>

      {activeTool === 'barista' ? (
        <div className="p-5 space-y-4">
          {/* Quick Prompts */}
          <div className="flex flex-wrap gap-2">
            {[
              'Surprise me with a dreamy pink iced drink under 1,200 PKR',
              'What is in the Lavender Taro Cloud Espresso?',
              'I want something dairy-free and caffeine-free',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendToBarista(prompt)}
                className="text-xs px-3 py-1.5 rounded-xl bg-[#FAF5F8] hover:bg-[#FCE7F3] text-[#3B2B2A] border border-[#3B2B2A]/10 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Chat Transcript */}
          <div className="h-64 overflow-y-auto space-y-3 pr-1">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#3B2B2A] text-white'
                      : 'bg-[#FAF5F8] border border-[#3B2B2A]/10 text-[#3B2B2A]'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.suggestion && msg.suggestion.menuItemId && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#3B2B2A]/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-[#75605E]">
                        <span className="font-semibold text-[#3B2B2A]">
                          {menu.find((m) => m.id === msg.suggestion?.menuItemId)?.name || 'Custom Drink'}
                        </span>
                        <span>
                          {' '}
                          · {msg.suggestion.size || 'Regular'} · {msg.suggestion.milk || 'Whole Dairy'} ·{' '}
                          {msg.suggestion.sugarLevel || '50% Half'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplySuggestion(msg.suggestion!)}
                        className="px-3 py-1.5 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Customize & Order</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {baristaLoading && (
              <div className="text-xs text-[#75605E] italic px-2">
                Mochi-Bot Barista is crafting a response...
              </div>
            )}
          </div>

          {baristaError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs text-red-800">
              {baristaError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendToBarista();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Mochi-Bot for a drink, ingredients, or custom order..."
              className="flex-1 rounded-xl border border-[#3B2B2A]/15 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E85D88]"
            />
            <button
              type="submit"
              disabled={baristaLoading}
              className="px-4 py-2.5 rounded-xl bg-[#E85D88] hover:bg-[#D84B77] text-white text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-[#FAF5FC] border border-[#8C6BC8]/20 p-3.5 text-xs text-[#3B2B2A]">
            <p className="font-semibold">AI Nutritionist Profile Snapshot</p>
            <p className="text-[#75605E] mt-0.5">
              Age: {dietaryProfile?.age ?? 'Not set'} · Preferences:{' '}
              {dietaryProfile?.preferences?.join(', ') || 'None specified'} · Allergies:{' '}
              {dietaryProfile?.allergies?.join(', ') || 'None specified'}
              {dietaryProfile?.healthNotes ? ` · Notes: ${dietaryProfile.healthNotes}` : ''}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#3B2B2A] mb-2">
              Select Your Health Concerns & Sensitivities
            </p>
            <div className="flex flex-wrap gap-1.5">
              {HEALTH_CONCERN_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleConcern(tag)}
                  className={`px-3 py-1.5 rounded-xl text-xs border transition-colors ${
                    selectedConcerns.includes(tag)
                      ? 'bg-[#EDE9FE] border-[#8C6BC8] text-[#5B21B6] font-semibold'
                      : 'bg-white border-[#3B2B2A]/15 text-[#75605E] hover:text-[#3B2B2A]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={runNutritionist} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={goalQuery}
              onChange={(e) => setGoalQuery(e.target.value)}
              placeholder="Describe any health concerns (e.g. insulin resistance, lactose intolerance, acidity)..."
              className="flex-1 rounded-xl border border-[#3B2B2A]/15 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={healthLoading}
              className="px-4 py-2.5 rounded-xl bg-[#8C6BC8] hover:bg-[#7A59B5] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-60"
            >
              {healthLoading ? 'Consulting Nutritionist...' : 'Ask AI Nutritionist'}
            </button>
          </form>

          {healthError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs text-red-800">
              {healthError}
            </div>
          )}

          {nutritionResult && (
            <div className="space-y-3">
              <p className="text-sm text-[#3B2B2A] leading-relaxed">{nutritionResult.summary}</p>
              {nutritionResult.cautionNotes && (
                <p className="text-xs text-[#75605E] bg-[#FAF5F8] border border-[#3B2B2A]/10 rounded-xl px-3.5 py-2">
                  <strong>Ingredient Note:</strong> {nutritionResult.cautionNotes}
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {nutritionResult.recommendations.map((rec, i) => {
                  const matched = menu.find((m) => m.id === rec.menuItemId);
                  return (
                    <div
                      key={i}
                      className="rounded-2xl border border-[#3B2B2A]/10 bg-[#FCF9FC] p-3.5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-semibold text-sm text-[#3B2B2A]">{rec.drinkName}</h4>
                          {matched && (
                            <span className="text-xs font-mono font-semibold text-[#E85D88] tabular-nums whitespace-nowrap">
                              {formatPkr(matched.basePricePkr)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#8C6BC8] font-medium mt-1">
                          {rec.recommendedMilk} · {rec.recommendedSugar}
                        </p>
                        <p className="text-xs text-[#75605E] mt-1">{rec.nutritionSummary}</p>
                        <p className="text-xs text-[#3B2B2A] mt-1.5">{rec.whyItFits}</p>
                      </div>
                      {matched && (
                        <button
                          type="button"
                          onClick={() =>
                            onApplySuggestedDrink(matched, {
                              milk: (rec.recommendedMilk as DrinkCustomization['milk']) || 'Oat Milk',
                              sugarLevel:
                                (rec.recommendedSugar as DrinkCustomization['sugarLevel']) || '25% Light',
                            })
                          }
                          className="mt-3 w-full py-2 rounded-xl bg-white border border-[#3B2B2A]/15 hover:border-[#E85D88] text-xs font-semibold text-[#3B2B2A]"
                        >
                          Customize This Match
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="rounded-xl bg-[#FFF6EE] border border-[#F59E0B]/30 p-3 text-xs text-[#78350F] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{nutritionResult.medicalDisclaimer}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
