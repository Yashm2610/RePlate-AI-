import { api } from '../services/api';
import type { Donation, FoodCategory, NGOMatch } from '../types';
import { FOOD_CATEGORIES } from '../types';
import { formatNumber, formatTimeLeft } from '../utils';

/**
 * Rule-based operations assistant. It answers a fixed set of questions using live
 * API data (server-computed urgency and matching). No language model is involved,
 * and it says so in every answer.
 */
export interface AssistantAnswer {
  text: string;
  donations?: Donation[];
  matches?: NGOMatch[];
  followUps?: string[];
}

export const SUGGESTED_QUESTIONS = [
  'What needs pickup urgently?',
  'What expires in the next 3 hours?',
  'Which NGO fits the top-priority donation best?',
  'Give me a summary of open donations'
];

const CATEGORY_WORDS: [RegExp, FoodCategory][] = [
  [/cooked|meal|hot food/, 'Cooked Meals'],
  [/bak|bread|pastr/, 'Bakery & Pastry'],
  [/produce|fruit|vegetable|veg\b/, 'Fresh Produce'],
  [/dairy|milk|cheese|yogh?urt|refrigerat/, 'Dairy & Refrigerated'],
  [/packaged|canned|tin/, 'Packaged & Canned'],
  [/beverage|drink|juice/, 'Beverages']
];

function list(donations: Donation[], max = 5): string {
  return donations
    .slice(0, max)
    .map((d) => `• ${d.food_name} (${formatNumber(d.quantity, 1)} ${d.unit}, ${d.pickup_area || d.pickup_location}): ${formatTimeLeft(d.pickup_deadline).text}`)
    .join('\n');
}

export async function askAssistant(question: string): Promise<AssistantAnswer> {
  const q = question.toLowerCase();
  const available = (await api.listDonations({ status: 'available', limit: 500 })).sort((a, b) => b.priority_score - a.priority_score);

  if (/urgent|critical|immediate|asap|priority/.test(q) && !/ngo|match|fit/.test(q)) {
    const urgent = available.filter((d) => d.urgency === 'critical' || d.urgency === 'high');
    if (!urgent.length) return { text: 'No available donation is rated high or critical urgency right now.' };
    return {
      text: `${urgent.length} available donation(s) are rated high or critical by the server's urgency score:\n${list(urgent)}`,
      donations: urgent.slice(0, 5),
      followUps: ['Which NGO fits the top-priority donation best?']
    };
  }

  const hoursMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:h|hour)/);
  if (/expir|deadline|soon|next/.test(q)) {
    const hours = hoursMatch ? Number(hoursMatch[1]) : 3;
    const soon = available.filter((d) => d.hours_remaining <= hours);
    if (!soon.length) return { text: `Nothing available has a deadline within ${hours} hour(s).` };
    return { text: `${soon.length} donation(s) must be collected within ${hours} hour(s):\n${list(soon)}`, donations: soon.slice(0, 5) };
  }

  if (/ngo|match|fit|who should/.test(q)) {
    const target = available[0];
    if (!target) return { text: 'There are no available donations to match right now.' };
    const matches = await api.getMatches(target.id);
    const eligible = matches.filter((m) => m.eligible);
    if (!eligible.length)
      return { text: `No NGO is currently eligible for "${target.food_name}". Most common reasons: ${matches[0]?.ineligibility_reasons.join('; ') || 'none reported'}.`, donations: [target] };
    const top = eligible.slice(0, 3);
    return {
      text: `Top matches for "${target.food_name}" (highest-priority available donation):\n${top
        .map((m, i) => `${i + 1}. ${m.ngo_name}: score ${m.match_score}/100${m.distance_km !== null ? `, ${formatNumber(m.distance_km, 1)} km` : ''}${m.eta_minutes !== null ? `, ETA ~${m.eta_minutes} min` : ''}`)
        .join('\n')}\n\n${top[0].explanation}`,
      donations: [target],
      matches: top
    };
  }

  const category = CATEGORY_WORDS.find(([re]) => re.test(q))?.[1];
  if (category) {
    const inCategory = available.filter((d) => d.category === category);
    return inCategory.length
      ? { text: `${inCategory.length} available ${category.toLowerCase()} donation(s):\n${list(inCategory)}`, donations: inCategory.slice(0, 5) }
      : { text: `No ${category.toLowerCase()} donations are available right now.` };
  }

  if (/summary|overview|how many|status|open/.test(q)) {
    const meals = available.reduce((sum, d) => sum + d.estimated_meals, 0);
    const byCategory = FOOD_CATEGORIES.map((c) => [c, available.filter((d) => d.category === c).length] as const).filter(([, n]) => n > 0);
    return {
      text: available.length
        ? `${available.length} donation(s) are waiting for an NGO, about ${formatNumber(meals)} meals (estimated).\n${byCategory.map(([c, n]) => `• ${c}: ${n}`).join('\n')}`
        : 'No donations are waiting for an NGO right now.',
      followUps: ['What needs pickup urgently?']
    };
  }

  return {
    text: "I can only answer a few kinds of question, using live platform data. Try one of these, or ask about a food type such as 'bakery' or 'dairy'.",
    followUps: SUGGESTED_QUESTIONS
  };
}
