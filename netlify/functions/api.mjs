import { getStore } from "@netlify/blobs";
import { SEED_RECIPES, seedDays } from "../lib/seed.mjs";
import { FOODS } from "../lib/foods.mjs";
import { makeEngine } from "../lib/engine.mjs";
import { applyV4 } from "../lib/prefs-v4.mjs";
import { completeSide } from "../lib/plate.mjs";
import { applySides, withSides } from "../lib/sides.mjs";
import { applySafety } from "../lib/safety.mjs";
import { SCRAMBLED, STAPLES, VEAL_PORK } from "../lib/seed-more.mjs";
import { applyBreakfast, COURGETTE_COOKIES, SPANAK_COURGETTE, markFreezes } from "../lib/breakfast.mjs";
import { applyFamily } from "../lib/family.mjs";
import { pushKeys, pushTo } from "../lib/push.mjs";
import { requestAI } from "../lib/ai.mjs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

// Deep-merge a patch into a target. null deletes a key.
function merge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (v === null) delete target[k];
    else if (isObj(v)) target[k] = merge(isObj(target[k]) ? target[k] : {}, v);
    else target[k] = v;
  }
  return target;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// "2026-11-28 Saturday, 2026-11-29 Sunday, ..." so the AI never guesses which weekday a date is
const WDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekDays = (start) => [...Array(7)].map((_, i) => { const d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i); return `${d.toISOString().slice(0, 10)} ${WDAYS[d.getUTCDay()]}`; }).join(", ");
const DATA_VERSION = 15;
const DEFAULT_SETTINGS = {
  people: ["Amir", "Catherine", "Lia"],
  milkDefault: 600,
  drops: 3,
  iuPerDrop: 200,
  dropName: "D3 Fix Drops 200 IU (InterMed)",
  dropUg: 15,
  vitDTarget: 15,
  // Per 100 ml. Default: USDA FDC 170993, toddler formula ready-to-feed. Replace with the values on her tin.
  formula: { name: "LiptoGROW Plus 3", kcal: 64.23, protein: 1.8, fat: 2.84, fibre: 0.49, calcium: 75.6, iron: 0.95, vitD: 1.15, vitA: 67.51, vitC: 13.5, zinc: 0.74, omega3: 6.75 },
};

const ABOUT = `Ariadne is 16 months old and lives in Dubai. No food allergies seen so far. She loves chicken in any form (wings, breast, thighs, roast chicken); with roast chicken the family also roasts potatoes and sweet potatoes, but it is not yet clear she eats those, so check the log. She loves oat pancakes, beef meatballs, Greek youvarlakia soup, salmon, potatoes, carrots, spinach and fruit. Her breakfast is ALWAYS just 3 spanakopita triangles (shop-bought, frozen, cooked in the air fryer), nothing else with them: plan breakfast as recipe spanakonly every day and never change it. Everything else the family cooks from scratch at home, so suggest home-cooked recipes, not ready-made products. She eats carrot cookies made with Greek yoghurt and eggs (that is how the family gets yoghurt and egg into her), and vegetables hidden in meatballs. She dislikes purées, mushy, creamy and saucy textures: she wants firm, crisp, finger-food shapes she can hold (fritters, bites, fingers, mini muffins, patties, bakes, soft meatballs). She REJECTS banana (mainly the smell) and GAGS on plain yoghurt: never use banana, and use yoghurt only baked into something (cookies, muffins, marinades). Her day: breakfast about 8:30, lunch 13:00, dinner 17:30, bath 17:30 to 18:00; most mornings she has a class (swimming, Gymboree, baby sensory or messy play), so snacks should travel well. She adores the ready-made spiced rice from Carnistore (library: sidespicedrice, shop-bought): use it as her carb side about once every week or two, never twice in the same week. VARIETY IN A DAY: don't repeat the same grain or filler on one day. If breakfast or snack already has oats (oat pancakes, oat cookies, porridge), no oat coating, oat crumb or oats in her lunch or dinner that day; the same for bread, pasta or rice twice in one day where an easy swap exists. Salmon she likes roasted plain with mustard, paprika and thyme, no coating. FAMILIAR WEEK, EASY POOS (from 26/11/2026 her poos are hard): build the week mostly from the dishes she has eaten well in the last few weeks (the family's tried menu), with just the ONE new lunch or dinner dish. Hide fruit in her meat every day: grated pear or apple, or chopped soft prunes or apricots in meatballs, patties and keftedakia, and prune or apricot cooked into sauces. Lean on pear, prunes, plums, kiwi, apricots and berries as her fruit sides; keep oats, wholemeal and veg high; cheese at most once a day; plain rice and white pasta not twice in one day. CURRENT PLAN FROM 28/11/2026, AGREED WITH THE PARENTS FOR HER CONSTIPATION (this overrides any older rule in these instructions where they conflict): Her main menu: breakfast is ONLY 3 spanakopita triangles; her usual milk routine is unchanged; her proteins are salmon, chicken, pork and veal (no beef, lamb or other fish); cook with olive oil and homemade broth. The same dish at lunch and dinner on a day is fine and keeps prep simple (the leftovers rhythm and the different-protein rule are relaxed). Swaps that stay in force: carrot, pear & prune muffins instead of carrot & apple cookies; pear (or prune) oat pancakes instead of plain or blueberry ones; sweet potato, potatoes or wholegrain pasta instead of frequent white rice; juicy chicken or chicken cooked in broth instead of air-fried chicken; soft vegetables with olive oil (steamed sweet potato, boiled or mashed potato, steamed green beans, broccoli, courgette) or the vegetable soup instead of roasted vegetable sides; fruit baked or cooked into recipes rather than served on the side. Snacks: carrot, pear & prune muffins, pear oat pancakes, avocado toast fingers. The goal is not to ban rice, pasta or roasting forever but to balance them with enough moisture, fibre and fruit she will actually eat. WATER: offer water in her cup with every meal and snack (fluids plus fibre keep her poos soft). QUANTITIES AND FOODS: stay close to Lia's week in portion sizes and in the kinds of food, just with fewer carbs (one starchy side a day). Don't plan around her weight: the parents handle that. BROTH WITH EVERY MEAL: every lunch and dinner that is NOT already a soup gets a small cup of warm homemade broth (about 120 ml) as one of its sides, written exactly as "cup of broth" in the side, next to her other sides. When the main or a side is a soup, the soup is her broth: no cup of broth with it. SNACKS ARE NEVER BLAND: season them gently, cinnamon, vanilla, cardamom or ginger for sweet ones; oregano, thyme, dill, cumin or sweet paprika for savoury ones (no salt, no chilli). Family staples she eats: chicken wings, chicken drumsticks, beef patties, chicken patties, meatball soup, salmon with potatoes or rice/orzo, watermelon and pancakes as snacks. The family is introducing veal and pork, mostly as keftedakia (small Greek meatballs, halved or flattened for her), soutzoukakia and patties; pork always cooked right through. Recipes marked (family recipe) are the family's own. Lean on them and on the dishes she eats well in the log; the rest of the library is for the one new dish and for rotating her favourites. Ideas the family wants to try: an omelette with cheese, and tahini mixed into yoghurt with fruit (remember she gags on plain yoghurt). Egg on its own was rejected earlier, but on 18/11/2026 she ate scrambled egg happily, so egg is back on: well-cooked scrambled egg with firm curds (no runny bits) and egg baked into recipes are both fine. Earlier she rejected purées of courgette, avocado and pear, but those foods are fine hidden in meatballs or bakes. She also enjoys bolognese, grilled chicken, Greek-style goat, soutzoukakia, diluted kefir, bakery foods, chicken patties, pancakes, carrot bites and watermelon (from Saturday 28/11/2026 the family is reintroducing celery and bell pepper: offer them as small visible sides a couple of times a week, celery always with the strings peeled off and steamed very soft, pepper roasted soft and peeled), and likes warm, well-seasoned family food rather than bland baby food. Bake and cook only what the week needs (halve a recipe when the week needs fewer portions) so she mostly eats fresh food, not frozen; freeze only the spare, cooled, with a sticker showing the name and the date it was made, and use frozen food within 3 months, oldest first. Lunch and dinner on the same day are never the same protein type, Catherine has other work so cooking stays around an hour a day, Saturday has no baking, and food is fresh where possible. Sunday is Catherine's day off: on Saturday she cooks for Saturday and Sunday, and on Sunday Amir and Lia only reheat, air-fry the frozen spanakopita triangles or serve no-cook food. Leftovers rhythm: the family cooks two dishes and each is eaten twice, swapped the next day. Day 1 lunch A and dinner B; day 2 lunch B and dinner A (e.g. Tuesday lunch beef patties is Wednesday dinner, Tuesday dinner salmon orzo is Wednesday lunch). Then two new dishes for days 3 and 4, and so on. The family is introducing small sea bream and large shrimp cooked in the air fryer (shellfish is an allergen: not cleared yet, so never plan shrimp). Choking safety (she is under 2): no hard raw chunks. Raw apple only grated (the family does not give apple slices, wedges or chunks, not even as a snack); baked or cooked apple is fine; raw carrot and other hard raw veg are grated or cooked soft; cucumber is peeled and cut into long thin spears, never rounds or cubes; round foods (grapes, cherry tomatoes, olives) are quartered lengthwise and blueberries squashed; hard cheese in thin slices or grated, not cubes; nuts only ground or as a thin smooth nut butter; no popcorn, whole nuts or hard sweets. Write the safe cut into every recipe method. She drinks about 600 ml of toddler formula a day and gets 3 drops of D3 Fix (200 IU each, 600 IU / 15 µg) every day.
FRUIT AND FIBRE (from 23/11/2026): her log shows fruit and fibre running low and she often leaves fruit served on its own, so treat fruit like vegetables: keep a visible fruit side AND hide fruit inside food. Grated apple or pear in meatballs, keftedakia and patties; apricot, prune or date purée, grated apple or squashed berries in cookies, muffins, pancakes and bakes; berries or grated apple cooked into oats; soft-simmered dried apricots or prunes in tomato sauces and stews. Never banana. Build fibre the same way: oats, wholemeal flour and homemade wholemeal bread, lentils and beans hidden in meat, ground chia or flaxseed in bakes, skin-on veg where it is safe.
Safety rules: no whole nuts, popcorn or whole roasted chickpeas; quarter round fruit and cherry tomatoes; no added salt, stock cubes or added sugar; rinse feta; cook egg through; take meat off the bone and check fish for bones. Ingredients must be easy to buy in Dubai. Greek and Mediterranean flavours welcome. OVEN: write every oven temperature as fan with the no-fan figure in brackets, e.g. "180°C fan (200°C without a fan)". Roast vegetables at 180°C fan (200°C without a fan), never hotter, and give times for that heat. Metric units, British spelling, concise.`;

const RECIPE_SHAPE = `{"title":"","meals":["breakfast"|"lunch"|"snack"|"dinner"],"time":"25 min","serves":4,"ingredients":["200 g chicken thigh, diced", "..."],"method":["step", "..."],"tip":"how to serve it so she eats it","parts":[{"name":"what is on her plate, e.g. Chicken bites","items":[["food_key", grams_in_ONE_toddler_portion]]}]}
"title" starts with the main ingredient so it is easy to find (e.g. "Beef patties with hidden courgette", "Salmon roasted with mustard", "Chicken drumsticks, lemon-oregano"). A lunch or dinner recipe is the main only: rice, pasta, potatoes or vegetables served next to it are sides, written in the meal's side, not in the recipe. "serves" = number of toddler portions the batch makes. "parts" = the separate things she sees on her plate (a single bake is one part; chicken with potatoes and carrots is three parts), so the family can log each one. Never lump separate things into one part: the carb and the vegetable are always their own parts (pasta and its sauce are two parts, potatoes and peppers are two parts); only things cooked into one dish (meatballs with hidden veg, a pasta bake, a soup) stay one part. "items" use ONLY these food keys, with grams as raw weight in one toddler portion; skip spices and herbs:
${Object.entries(FOODS).map(([k, f]) => `${k} (${f.name})`).join(", ")}`;

// When the app asks for a background run (the weekly plans), callAI stores the prompt as a job instead of
// streaming, and the ai-job-background function answers it without the ~10 second cut-off.
let JOB = null; // { store, origin } for the current request, or null to stream as usual

async function callAI(system, content, maxTokens) {
  if (JOB) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await JOB.store.setJSON("aijob:" + id, { status: "queued", at: Date.now(), system, content, maxTokens });
    const r = await fetch(new URL("/.netlify/functions/ai-job-background", JOB.origin), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!r || r.status >= 400) return json({ error: "Couldn't start the AI. Try again in a minute." }, 502);
    return json({ job: id });
  }
  const r = await requestAI({ system, content, maxTokens, stream: true });
  if (r.error) return json({ error: r.error }, r.status);
  return new Response(r.upstream.body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}


// ---------- Catherine's Day (house schedule at /house/) ----------
const HOUSE_DEFAULT = {
  // Activity start times by weekday (1 = Monday). Ariadne is out about 2 hours with Catherine.
  activities: { 1: { t: "08:30", label: "Activity" }, 2: { t: "14:15", label: "Activity" }, 3: { t: "15:30", label: "Activity" }, 4: { t: "15:00", label: "Activity" }, 5: { t: "14:30", label: "Activity" } },
  outMins: 120,
  sheetsDay: 2,        // bedsheets and towels: Tuesday (Monday morning is the 8:30 class)
  ironing: [],         // weekdays the ironing lady comes; laundry is done the day before
  night: { name: "", from: "19:00", to: "06:00" },
  weekly: [],          // repeating extra jobs: { id, dow, text, time }
};
const HDATE = /^\d{4}-\d{2}-\d{2}$/;
const hid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pruneDates = (o, keep) => { for (const k of Object.keys(o).sort().slice(0, -keep)) delete o[k]; return o; };

const clip = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");

export default async (req) => {
  const store = getStore({ name: "ari-meals", consistency: "strong" });
  const route = new URL(req.url).pathname.replace(/^\/api\/?/, "");

  // Profile pictures: GET /api/avatar/<name>
  if (req.method === "GET" && route.startsWith("avatar/")) {
    const name = decodeURIComponent(route.slice(7));
    const buf = await store.get("avatar:" + name, { type: "arrayBuffer" });
    if (!buf) return new Response("Not found", { status: 404 });
    return new Response(buf, { headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable" } });
  }

  // Notifications: the app asks for the public key, then saves this phone's subscription under who's using it
  if (req.method === "GET" && route === "push-key") return json({ key: (await pushKeys(store)).publicKey });

  // Background AI job: the app polls this until the answer is ready, then the job is removed.
  if (req.method === "GET" && route === "aijob") {
    const id = new URL(req.url).searchParams.get("id") || "";
    if (!/^[a-z0-9]{6,40}$/.test(id)) return json({ error: "Bad request" }, 400);
    const j = await store.get("aijob:" + id, { type: "json" });
    if (!j) return json({ status: "missing" }, 404);
    if (j.status === "queued" && Date.now() - j.at > 120000) return json({ status: "failed", error: "The AI job never started." });
    if (j.status === "running" && Date.now() - (j.started || j.at) > 900000) return json({ status: "failed", error: "The AI job timed out." });
    if (j.status === "done" || j.status === "failed") await store.delete("aijob:" + id).catch(() => {});
    return json({ status: j.status, text: j.text, error: j.error });
  }

  if (req.method === "GET" && route === "state") {
    let [days, recipes, settings, insight, asks] = await Promise.all([
      store.get("days", { type: "json" }),
      store.get("recipes", { type: "json" }),
      store.get("settings", { type: "json" }),
      store.get("insight", { type: "json" }),
      store.get("asks", { type: "json" }),
    ]);
    // One-off data upgrades. v2: recipes carry their plate parts; plan stores recipeId + side.
    // Seed recipes are refreshed, family-added recipes kept, and any day with something logged is left alone.
    if ((settings?.dataVersion || 0) < 2) {
      const seedIds = new Set(SEED_RECIPES.map((r) => r.id));
      recipes = [...SEED_RECIPES.map((r) => { const old = (recipes || []).find((x) => x.id === r.id); return old?.fav ? { ...r, fav: true } : r; }),
        ...(recipes || []).filter((r) => !seedIds.has(r.id))];
      days = days || {};
      for (const [k, v] of Object.entries(seedDays(recipes))) {
        const cur = days[k];
        const used = cur && (cur.vitD || cur.milk != null || Object.values(cur.meals || {}).some((m) => m && ((m.log && Object.keys(m.log).length) || m.like || m.notes)));
        if (!used) days[k] = { ...(cur || {}), meals: v.meals };
      }
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: 2 };
    }
    // v3: 47 more recipes, her fixed breakfast (spanakopita triangles & carrot cookie), roast chicken on Sundays.
    // Adds missing recipes only; changes the plan only from today on, and only where nothing has been logged.
    if ((settings?.dataVersion || 0) < 3) {
      const have = new Set((recipes || []).map((r) => r.id));
      recipes = [...(recipes || []), ...SEED_RECIPES.filter((r) => !have.has(r.id))];
      days = days || {};
      const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
      const untouched = (m) => !m || !((m.log && Object.keys(m.log).length) || m.like || m.notes);
      for (let i = 0; i < 14; i++) {
        const k = new Date(Date.parse(today) + i * 864e5).toISOString().slice(0, 10);
        const d = (days[k] = days[k] || {}); d.meals = d.meals || {};
        if (untouched(d.meals.breakfast)) d.meals.breakfast = { recipeId: "spanakonly" };
        if (new Date(k).getUTCDay() === 0 && untouched(d.meals.dinner)) d.meals.dinner = { recipeId: "roastchicken" };
      }
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: 3 };
    }
    // v4: family's 17/11 update (no banana, no plain yoghurt). Rewrites affected seed recipes, pauses the rest,
    // and swaps banana / yoghurt-bark snacks in unlogged days from today on.
    if ((settings?.dataVersion || 0) < 4) {
      recipes = applyV4(recipes || []);
      days = days || {};
      const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
      for (const [k, d] of Object.entries(days)) {
        if (k < today) continue;
        for (const m of Object.values(d.meals || {})) {
          if (!m || (m.log && Object.keys(m.log).length)) continue;
          if (m.custom && /banana/i.test(m.custom)) m.custom = m.custom.replace(/^banana \+ cheese cubes$/i, "Courgette & cheese muffins").replace(/banana/gi, "apple");
          if (m.side && /banana/i.test(m.side)) m.side = m.side.replace(/banana/gi, "apple");
          if (["yoghurtbark", "mangolollies", "tzatzikisticks", "bananaflax"].includes(m.recipeId)) { m.recipeId = null; m.custom = "Watermelon fingers"; }
        }
      }
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: 4 };
    }
    // v5: watermelon fingers as a real snack recipe; lunch and dinner never repeat breakfast's spanakopita.
    if ((settings?.dataVersion || 0) < 5) {
      const wm = SEED_RECIPES.find((r) => r.id === "watermelon");
      recipes = recipes || [];
      if (wm && !recipes.some((r) => r.id === "watermelon")) recipes.push(wm);
      days = days || {};
      const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
      for (const [k, d] of Object.entries(days)) {
        if (k < today) continue;
        const ms = d.meals || {};
        for (const [slot, m] of Object.entries(ms)) {
          if (!m || (m.log && Object.keys(m.log).length)) continue;
          const w = m.custom && m.custom.match(/^watermelon fingers(?:\s*\+\s*(.+))?$/i);
          if (w) { m.recipeId = "watermelon"; m.custom = null; if (w[1]) m.side = w[1]; }
          if ((slot === "lunch" || slot === "dinner") && ms.breakfast?.recipeId === "spanakbreakfast" && ["spanakopita", "frittata"].includes(m.recipeId)) m.recipeId = "chickenspinballs";
        }
      }
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: 5 };
    }
    // v6: every lunch and dinner gets protein + carb + veg; sides fill the gaps in unlogged days from today.
    if ((settings?.dataVersion || 0) < 6) {
      recipes = (recipes || []).map((r) => r.id === "meatballs" && r.title === "Hidden-veg meatballs" ? { ...r, title: "Turkey meatballs with veggies inside" } : r);
      const MOVE = {"chickpeafritters": ["snack", "side"], "broccoli": ["snack", "side"], "quinoabites": ["snack", "side"], "lentilpasties": ["snack", "side"], "spanakopita": ["snack", "side"], "vegfries": ["side", "snack"], "frittata": ["breakfast", "snack"], "lentilfritters": ["snack", "side"]};
      const REPL = {"chickpeafritters": "souvlaki", "broccoli": "broccolibake", "quinoabites": "salmoncakes", "lentilpasties": "pastitsio", "spanakopita": "chickenspinballs", "vegfries": "kofta", "frittata": "chickenspinballs", "lentilfritters": "keftedes"};
      recipes = recipes.map((r) => MOVE[r.id] ? { ...r, meals: MOVE[r.id] } : r);
      days = days || {};
      const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
      let n = 0;
      for (const k of Object.keys(days).sort()) {
        if (k < today) continue;
        const ms = days[k].meals || {};
        for (const slot of ["lunch", "dinner"]) {
          const m = ms[slot];
          if (!m || !m.recipeId || (m.log && Object.keys(m.log).length)) continue;
          if (REPL[m.recipeId]) { m.recipeId = REPL[m.recipeId]; m.side = null; }
          if (m.side && /tzatziki/i.test(m.side)) m.side = m.side.split(/\s*\+\s*/).filter((x) => !/tzatziki/i.test(x)).join(" + ") || null;
          const side = completeSide(FOODS, recipes, m, n++);
          if (side) m.side = side;
        }
      }
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: 6 };
    }
    // v7: recommended sides ("serve with"), no tzatziki with kofta; plans start from a recipe's sides.
    if ((settings?.dataVersion || 0) < 7) {
      recipes = applySides(recipes || []);
      days = days || {};
      const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
      let n = 0;
      for (const k of Object.keys(days).sort()) {
        if (k < today) continue;
        for (const slot of ["lunch", "dinner"]) {
          const m = (days[k].meals || {})[slot];
          if (!m || !m.recipeId || (m.log && Object.keys(m.log).length)) continue;
          const r = recipes.find((x) => x.id === m.recipeId);
          m.side = withSides(r, m.side);
          const side = completeSide(FOODS, recipes, m, n++);
          if (side) m.side = side;
        }
      }
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: 7 };
    }
    // v8: choking-safe prep (grated raw apple, peeled thin cucumber spears).
    if ((settings?.dataVersion || 0) < 8) recipes = applySafety(recipes || []);
    // v9: scrambled egg is back on (she ate it on 18/11/2026). v10: the family staples (wings, drumsticks, beef and chicken patties).
    if ((settings?.dataVersion || 0) < DATA_VERSION) {
      for (const r of [SCRAMBLED, ...STAPLES, ...VEAL_PORK, COURGETTE_COOKIES, SPANAK_COURGETTE]) if (!(recipes || []).some((x) => x.id === r.id)) recipes = [...(recipes || []), r];
      if ((settings?.dataVersion || 0) < 14) recipes = markFreezes(applyBreakfast(recipes));
      recipes = applyFamily(recipes);
      const daysTouched = (settings?.dataVersion || 0) < 8; // only the old migrations change days
      settings = { ...DEFAULT_SETTINGS, ...(settings || {}), dataVersion: DATA_VERSION };
      // Never rewrite days unless a migration changed them: a write here could undo a tick made during a deploy.
      await Promise.all([store.setJSON("recipes", recipes), daysTouched ? store.setJSON("days", days) : null, store.setJSON("settings", settings)]);
    }
    const shop = (await store.get("shop", { type: "json" })) || {};
    const pantry = (await store.get("pantry", { type: "json" })) || {};
    const adults = (await store.get("adults", { type: "json" })) || {};
    const groceries = (await store.get("groceries", { type: "json" })) || {};
    const ht = (await store.get("house-ticks", { type: "json" })) || {};
    const freezer = (await store.get("freezer", { type: "json" })) || {};
    const cookTicks = {}; for (const k of Object.keys(ht).sort().slice(-10)) cookTicks[k] = Object.fromEntries(Object.entries(ht[k] || {}).filter(([id]) => /^(cook|bake):/.test(id)));
    // Ariadne's Table and Catherine's Day don't need Lia & Amir's recipe library: leave it out so the app loads fast
    if (new URL(req.url).searchParams.has("lean") && adults._lib) { const { _lib, ...rest } = adults; return json({ days, recipes, settings: { ...DEFAULT_SETTINGS, ...settings }, insight, asks: (asks || []).slice(-60), shop, pantry, adults: rest, groceries, cookTicks, freezer }); }
    return json({ days, recipes, settings: { ...DEFAULT_SETTINGS, ...settings }, insight, asks: (asks || []).slice(-60), shop, pantry, adults, groceries, cookTicks, freezer });
  }

  // Plain-text report for Claude (or anyone) to read: what she ate, gaps, plan, recipes, and how to write back.
  if (req.method === "GET" && route === "report") {
    const [days, recipes, settings] = await Promise.all([
      store.get("days", { type: "json" }), store.get("recipes", { type: "json" }), store.get("settings", { type: "json" }),
    ]);
    const st = { days: days || {}, recipes: recipes || [], settings: { ...DEFAULT_SETTINGS, ...(settings || {}) } };
    const E = makeEngine(FOODS, () => st);
    const url = new URL(req.url);
    const dubai = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
    const today = DATE_RE.test(url.searchParams.get("today") || "") ? url.searchParams.get("today") : dubai;
    const n = Math.min(Math.max(+url.searchParams.get("days") || 7, 1), 28);
    const A = E.analyse(today, n);
    const planLine = (k) => {
      const d = st.days[k] || {}, ms = d.meals || {};
      return `${E.dayTitle(k)} (${k})${d.vitD?.done ? " · vitamin D given" : ""}${d.poop?.n != null ? ` · poops: ${d.poop.n}` : d.poop?.v ? ` · pooped: ${d.poop.v}` : ""}${d.water != null ? ` · water: ${d.water} cups` : ""}${d.milk != null ? ` · formula: ${d.milk} ml${Array.isArray(d.feeds) && d.feeds.length ? ` (${d.feeds.map((f) => `${f.t || "?"} ${f.ml ?? "?"} ml`).join(", ")})` : ""}` : ""}\n` + E.SLOTS.map(([s, l]) => `  ${l}: ${E.mealTitle(ms[s]) || "-"}${ms[s]?.recipeId ? ` [${ms[s].recipeId}]` : ""}`).join("\n")
        + (d.poopNotes ? `\n  Poop notes: ${d.poopNotes}` : "") + (d.notes ? `\n  Other notes: ${d.notes}` : "");
    };
    const out = [
      `# Ariadne's Table: report for ${E.dayTitle(today)} ${today.slice(0, 4)}`,
      `Generated ${new Date().toISOString()}. Ariadne is 16 months (born 18/07/2025). Dislikes purées, mushy, creamy and saucy textures. Formula (${st.settings.formula?.name || "toddler formula"}) default ${st.settings.milkDefault} ml/day, vitamin D drops ${st.settings.dropUg} µg, vitamin D target ${st.settings.vitDTarget} µg.`,
      ``, `## Nutrition, last ${n} days (deterministic, USDA-based)`, E.analysisText(A),
      ``, `## Library recipes that best cover the gaps`, E.rankRecipes(A).map((x) => `- ${x.r.title} [${x.r.id}]: ${x.hits.join(", ")}`).join("\n") || "- none needed",
      ``, `## Plan, today and next 7 days`, [...Array(8)].map((_, i) => planLine(E.addDays(today, i))).join("\n"),
      ``, `## Recipe library (id: title [meals] · per-portion iron/calcium/vitA)`,
      st.recipes.map((r) => { const t = E.recipeNutrition(r); return `- ${r.id}: ${r.title} [${(r.meals || []).join("/")}] · ${E.r1(t.iron || 0)} mg / ${Math.round(t.calcium || 0)} mg / ${Math.round(t.vitA || 0)} µg${r.fav ? " · favourite" : ""}`; }).join("\n"),
      ``, `## Food keys for recipe parts (grams per toddler portion, raw weight)`, Object.entries(FOODS).map(([k, f]) => `${k} (${f.name})`).join(", "),
      ``, `## Writing back (JSON over POST, same origin)`,
      `- Add or update a recipe: POST /api/recipe {"recipe":{"id","title","meals":["lunch"],"time","serves","ingredients":[],"method":[],"tip","parts":[{"name":"Chicken bites","items":[["chicken_thigh",40]]}]}}`,
      `- Put a recipe in the plan: POST /api/days {"patches":{"YYYY-MM-DD":{"meals":{"lunch":{"recipeId":"id","side":"orange segments","custom":null}}}}}`,
      `- Full data as JSON: GET /api/state`,
    ].join("\n");
    return new Response(out, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }

  if (req.method === "GET" && route === "house") {
    const [house, ticks, extras, asks, settings] = await Promise.all([
      store.get("house", { type: "json" }), store.get("house-ticks", { type: "json" }),
      store.get("house-extras", { type: "json" }), store.get("house-asks", { type: "json" }), store.get("settings", { type: "json" }),
    ]);
    return json({ house: { ...HOUSE_DEFAULT, ...(house || {}) }, ticks: ticks || {}, extras: extras || {}, asks: (asks || []).slice(-60),
      people: settings?.people || ["Amir", "Catherine", "Lia"], avatars: settings?.avatars || {} });
  }

  if (req.method !== "POST") return json({ error: "Not found" }, 404);
  const raw = await req.text();
  if (raw.length > (route === "ai" || route === "list-photo" ? 5_500_000 : 400_000)) return json({ error: "Too large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Bad request" }, 400); }

  if (route === "days") {
    if (!isObj(body.patches)) return json({ error: "Bad request" }, 400);
    const days = (await store.get("days", { type: "json" })) || {};
    for (const [date, patch] of Object.entries(body.patches)) {
      if (!DATE_RE.test(date) || !isObj(patch)) continue;
      days[date] = merge(isObj(days[date]) ? days[date] : {}, patch);
    }
    await store.setJSON("days", days);
    return json({ ok: true, days });
  }

  if (route === "recipe" || route === "recipes") {
    const list = route === "recipes" ? body.recipes : [body.recipe];
    if (!Array.isArray(list) || !list.every((r) => isObj(r) && r.id && r.title)) return json({ error: "Bad request" }, 400);
    const recipes = (await store.get("recipes", { type: "json" })) || [];
    for (const r of list) {
      const i = recipes.findIndex((x) => x.id === r.id);
      if (i >= 0) recipes[i] = r; else recipes.push(r);
    }
    await store.setJSON("recipes", recipes);
    return json({ ok: true, recipes });
  }

  if (route === "recipe-delete") {
    const recipes = ((await store.get("recipes", { type: "json" })) || []).filter((x) => x.id !== body.id);
    await store.setJSON("recipes", recipes);
    return json({ ok: true, recipes });
  }

  // Shopping tick list: which items are already in the bag, per week (shared between phones).
  // Amir & Lia's meals: overrides per day and meal ("same" as Ariadne, "swap", "out", or their own text).
  if (route === "adult-set") {
    const k = String(body.k || ""), slot = String(body.slot || ""), who = String(body.who || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !["breakfast", "lunch", "dinner"].includes(slot) || !["lia", "amir", "eaten"].includes(who)) return json({ error: "Bad request" }, 400);
    const adults = (await store.get("adults", { type: "json" })) || {};
    const v = isObj(body.value) ? { mode: clip(body.value.mode, 12), text: clip(body.value.text, 160), by: clip(body.by, 40) } : null;
    ((adults[k] ??= {})[slot] ??= {});
    if (v && v.mode) adults[k][slot][who] = v; else delete adults[k][slot][who];
    for (const d of Object.keys(adults).filter((x) => !x.startsWith("_")).sort().slice(0, -120)) delete adults[d];
    await store.setJSON("adults", adults);
    return json({ ok: true, adults });
  }
  // Lia & Amir: save an AI-planned week ({k:{slot:plan}}); a plan of null clears that meal back to the default
  if (route === "adult-plan-save") {
    const adults = (await store.get("adults", { type: "json" })) || {};
    const dish = (d) => isObj(d) && d.title ? { title: clip(d.title, 120), ing: (Array.isArray(d.ing) ? d.ing : []).map((x) => clip(x, 220)).filter(Boolean).slice(0, 25), method: (Array.isArray(d.method) ? d.method : []).map((x) => clip(x, 400)).filter(Boolean).slice(0, 12), time: clip(d.time, 30) } : null;
    for (const [k, slots] of Object.entries(isObj(body.plans) ? body.plans : {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !isObj(slots)) continue;
      for (const [sl, pl] of Object.entries(slots)) {
        if (!["breakfast", "lunch", "dinner"].includes(sl)) continue;
        const cur = ((adults[k] ??= {})[sl] ??= {});
        if (!isObj(pl)) { delete cur.plan; continue; }
        cur.plan = pl.share ? { share: clip(pl.share, 80), locked: !!pl.locked, ...(pl.side ? { side: clip(pl.side, 120) } : {}) } : { ...dish(pl), amir: dish(pl.amir), locked: !!pl.locked, ...(pl.lib ? { lib: clip(pl.lib, 60) } : {}), ...(pl.side ? { side: clip(pl.side, 160) } : {}), ...(pl.left ? { left: true } : {}) };
        if (body.reset) { delete cur.lia; delete cur.amir; }
      }
    }
    await store.setJSON("adults", adults);
    return json({ ok: true, adults });
  }
  // Lia & Amir's own recipe library (dishes they like; the AI fills empty meals from it first)
  if (route === "adult-lib" || route === "adult-lib-del") {
    const adults = (await store.get("adults", { type: "json" })) || {};
    const lib = adults._lib || [];
    const dish = (d) => isObj(d) && d.title ? { title: clip(d.title, 120), ing: (Array.isArray(d.ing) ? d.ing : []).map((x) => clip(x, 220)).filter(Boolean).slice(0, 30), method: (Array.isArray(d.method) ? d.method : []).map((x) => clip(x, 400)).filter(Boolean).slice(0, 14) } : null;
    if (route === "adult-lib") {
      for (const r of (Array.isArray(body.recipes) ? body.recipes : []).slice(0, 40)) {
        if (!isObj(r) || !r.title) continue;
        const id = clip(r.id, 60) || clip(r.title, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const meals = (Array.isArray(r.meals) ? r.meals : ["lunch", "dinner"]).filter((m) => ["breakfast", "lunch", "dinner", "side", "basic", "dessert"].includes(m));
        const rec = { id, ...dish(r), meals: meals.length ? meals : ["lunch", "dinner"], time: clip(r.time, 30), serves: clip(r.serves, 40), cat: clip(r.cat, 30), fav: !!r.fav, tip: clip(r.tip, 300), amir: dish(r.amir), ...(r.side ? { side: clip(r.side, 160) } : {}), ...(r.ari ? { ari: clip(r.ari, 80) } : {}), at: new Date().toISOString() };
        const i = lib.findIndex((x) => x.id === id); if (i >= 0) lib[i] = rec; else lib.push(rec);
      }
    } else { const i = lib.findIndex((x) => x.id === body.id); if (i >= 0) lib.splice(i, 1); }
    adults._lib = lib;
    await store.setJSON("adults", adults);
    return json({ ok: true, adults });
  }
  // Lia & Amir settings: Amir's allergies and how big a grown-up portion is (in Ariadne's portions)
  if (route === "adult-prefs") {
    const adults = (await store.get("adults", { type: "json" })) || {};
    const known = ["fish", "seafood", "chickpeas", "nuts"];
    const pr = isObj(body.prefs) ? body.prefs : {};
    adults._prefs = { allergies: (Array.isArray(pr.allergies) ? pr.allergies : known).filter((a) => known.includes(a)), other: clip(pr.other, 160), portion: Math.min(5, Math.max(1, +pr.portion || 3)) };
    await store.setJSON("adults", adults);
    return json({ ok: true, adults });
  }
  // Extra things for the house shopping (typed, or read from a photo of a written list), per shopping week.
  if (route === "grocery-add" || route === "grocery-del") {
    const w = String(body.w || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return json({ error: "Bad request" }, 400);
    const g = (await store.get("groceries", { type: "json" })) || {};
    const list = g[w] || [];
    if (route === "grocery-add") {
      const items = (Array.isArray(body.items) ? body.items : [body.text]).map((t) => clip(t, 80)).filter(Boolean).slice(0, 60);
      for (const t of items) if (!list.some((x) => x.t.toLowerCase() === t.toLowerCase())) list.push({ id: Math.random().toString(36).slice(2, 9), t, by: clip(body.by, 40), at: new Date().toISOString() });
    } else { const i = list.findIndex((x) => x.id === body.id); if (i >= 0) list.splice(i, 1); }
    g[w] = list;
    for (const k of Object.keys(g).sort().slice(0, -10)) delete g[k];
    await store.setJSON("groceries", g);
    return json({ ok: true, groceries: g });
  }
  // Read a photo of a handwritten shopping list and return the items in plain English.
  if (route === "list-photo") {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return json({ error: "AI isn't switched on for this site yet." }, 503);
    const img = String(body.image || ""), mt = ["image/jpeg", "image/png", "image/webp"].includes(body.mt) ? body.mt : "image/jpeg";
    if (!img || img.length > 5_000_000) return json({ error: "Bad image" }, 400);
    const base = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
    const r = await fetch(`${base}/v1/messages`, { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.AI_MODEL || "claude-sonnet-4-5", max_tokens: 1200,
        system: "You read photos of handwritten or printed shopping lists for a family in Dubai. Return ONLY a JSON array of strings: one item per entry, in simple everyday English as you'd write it on a list (e.g. \"Washing-up liquid\", \"Milk 2 L\", \"Bin bags\"). Keep any quantity written next to the item. Skip crossed-out items, headings and anything unreadable. No other text.",
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mt, data: img } }, { type: "text", text: "List the items on this shopping list." }] }] }) });
    if (!r.ok) { console.log("photo AI error", r.status, (await r.text().catch(() => "")).slice(0, 300)); return json({ error: "Couldn't read the photo. Try again." }, 502); }
    const j = await r.json();
    const txt = (j.content || []).map((c) => c.text || "").join("");
    let items = [];
    try { items = JSON.parse(txt.slice(txt.indexOf("["), txt.lastIndexOf("]") + 1)); } catch { items = []; }
    return json({ items: (Array.isArray(items) ? items : []).map((t) => clip(String(t), 80)).filter(Boolean).slice(0, 60) });
  }
  if (route === "shop-tick" || route === "shop-clear") {
    const w = String(body.w || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return json({ error: "Bad request" }, 400);
    const shop = (await store.get("shop", { type: "json" })) || {};
    const set = new Set(shop[w] || []);
    if (route === "shop-clear") set.clear();
    else { const k = clip(body.k, 80); if (!k) return json({ error: "Bad request" }, 400); body.on ? set.add(k) : set.delete(k); }
    shop[w] = [...set];
    for (const k of Object.keys(shop).sort().slice(0, -8)) delete shop[k];
    await store.setJSON("shop", shop);
    return json({ ok: true, shop });
  }
  // Kitchen check before shopping: what's already at home, and who confirmed the list is ready.
  if (route === "push-sub" || route === "push-unsub" || route === "push-test") {
    const subs = (await store.get("pushsubs", { type: "json" })) || {};
    const ep = clip(body.sub?.endpoint || body.endpoint, 600);
    if (route === "push-test") { const n = await pushTo(store, clip(body.who, 40), { title: "Notifications are on", body: "This is how they'll look: silent, on your lock screen.", url: clip(body.url, 120) || "/" }); return json({ ok: true, sent: n }); }
    if (!ep || !/^https:\/\//.test(ep)) return json({ error: "Bad request" }, 400);
    if (route === "push-unsub") delete subs[ep];
    else { const who = clip(body.who, 40); if (!["Amir", "Lia", "Catherine"].includes(who)) return json({ error: "Pick who you are first" }, 400);
      subs[ep] = { who, app: clip(body.app, 20), sub: { endpoint: ep, keys: { p256dh: clip(body.sub?.keys?.p256dh, 200), auth: clip(body.sub?.keys?.auth, 100) } }, at: new Date().toISOString() }; }
    await store.setJSON("pushsubs", subs);
    return json({ ok: true });
  }

  if (route === "pantry-tick" || route === "pantry-done") {
    const w = String(body.w || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return json({ error: "Bad request" }, 400);
    const pantry = (await store.get("pantry", { type: "json" })) || {};
    const p = pantry[w] || { have: [] };
    if (route === "pantry-tick") { const k = clip(body.k, 80); if (!k) return json({ error: "Bad request" }, 400); const set = new Set(p.have || []); body.on ? set.add(k) : set.delete(k); p.have = [...set]; }
    else if (body.undo) { delete p.by; delete p.at; }
    else { p.by = clip(body.by, 40); p.at = new Date().toISOString(); }
    pantry[w] = p;
    for (const k of Object.keys(pantry).sort().slice(0, -8)) delete pantry[k];
    await store.setJSON("pantry", pantry);
    // Kitchen check done: tell Lia the list is ready (only Lia, and only when it's newly done)
    if (route === "pantry-done" && !body.undo) {
      const d = new Date(w + "T00:00:00Z"), e = new Date(d.getTime() + 6 * 864e5), M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      const range = d.getUTCMonth() === e.getUTCMonth() ? `${d.getUTCDate()}–${e.getUTCDate()} ${M[e.getUTCMonth()]}` : `${d.getUTCDate()} ${M[d.getUTCMonth()]}–${e.getUTCDate()} ${M[e.getUTCMonth()]}`;
      try { await pushTo(store, "Lia", { title: "Shopping list is ready", body: `${p.by || "Catherine"} checked the kitchen. The list for ${range} is ready to shop.`, url: `/?shop=${w}` }); } catch {}
    }
    return json({ ok: true, pantry });
  }

  // Kitchen helper questions: saved Q&A, and Amir's replies (which become house rules for the helper).
  if (route === "ask-save") {
    const it = body.item;
    if (!isObj(it) || !String(it.q || "").trim()) return json({ error: "Bad request" }, 400);
    const asks = (await store.get("asks", { type: "json" })) || [];
    const item = { id: "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q: clip(it.q, 1500), who: clip(it.who, 40), at: new Date().toISOString(),
      answer: clip(it.answer, 4000), escalate: ["yes", "urgent"].includes(it.escalate) ? it.escalate : "no", toAmir: clip(it.toAmir, 600) };
    asks.push(item);
    await store.setJSON("asks", asks.slice(-300));
    return json({ ok: true, item, asks: asks.slice(-60) });
  }
  if (route === "ask-reply") {
    const asks = (await store.get("asks", { type: "json" })) || [];
    const it = asks.find((x) => x.id === body.id);
    if (!it) return json({ error: "Not found" }, 404);
    if (body.reply === null) { delete it.reply; delete it.replyBy; delete it.replyAt; }
    else { it.reply = clip(body.reply, 2000); it.replyBy = clip(body.by, 40); it.replyAt = new Date().toISOString(); }
    if (body.done) it.done = true;
    await store.setJSON("asks", asks);
    return json({ ok: true, asks: asks.slice(-60) });
  }

  // Catherine's Day: ticks, one-off jobs, schedule settings, questions.
  if (route === "house-tick") {
    const d = String(body.date || ""), id = clip(body.id, 120);
    if (!HDATE.test(d) || !id) return json({ error: "Bad request" }, 400);
    const ticks = (await store.get("house-ticks", { type: "json" })) || {};
    const day = ticks[d] || {};
    if (body.on) day[id] = { by: clip(body.by, 40), at: new Date().toISOString() }; else delete day[id];
    ticks[d] = day;
    await store.setJSON("house-ticks", pruneDates(ticks, 70));
    return json({ ok: true, ticks });
  }
  if (route === "freezer") {
    // What's actually in the freezer: { id: { n, at, by } } — set by hand; the app works down from it
    const fz = (await store.get("freezer", { type: "json" })) || {};
    for (const [id, v] of Object.entries(body.items || {})) {
      const key = clip(id, 80); if (!key) continue;
      if (v == null) delete fz[key];
      else if (Number.isFinite(+v.n) && +v.n >= 0 && HDATE.test(String(v.at || ""))) fz[key] = { n: Math.round(+v.n * 2) / 2, at: String(v.at), by: clip(v.by, 40) };
    }
    await store.setJSON("freezer", fz);
    return json({ ok: true, freezer: fz });
  }
  if (route === "house-extra") {
    const d = String(body.date || "");
    if (!HDATE.test(d)) return json({ error: "Bad request" }, 400);
    const extras = (await store.get("house-extras", { type: "json" })) || {};
    const list = extras[d] || [];
    if (body.remove) extras[d] = list.filter((x) => x.id !== body.remove);
    else {
      const text = clip(body.text, 200).trim();
      if (!text) return json({ error: "Type the job first." }, 400);
      list.push({ id: "x" + hid(), text, time: /^\d{2}:\d{2}$/.test(body.time || "") ? body.time : "", mins: Math.min(Math.max(+body.mins || 30, 5), 240), by: clip(body.by, 40) });
      extras[d] = list;
    }
    if (!extras[d]?.length) delete extras[d];
    await store.setJSON("house-extras", pruneDates(extras, 70));
    return json({ ok: true, extras });
  }
  if (route === "house-settings") {
    if (!isObj(body.house)) return json({ error: "Bad request" }, 400);
    const cur = { ...HOUSE_DEFAULT, ...((await store.get("house", { type: "json" })) || {}) };
    const h = body.house, out = { ...cur };
    if (isObj(h.activities)) {
      out.activities = {};
      for (const dw of [1, 2, 3, 4, 5, 6]) { const a = h.activities[dw]; if (isObj(a) && /^\d{2}:\d{2}$/.test(a.t || "")) out.activities[dw] = { t: a.t, label: clip(a.label, 40) || "Activity" }; }
    }
    if (h.outMins != null) out.outMins = Math.min(Math.max(+h.outMins || 120, 30), 300);
    if (h.sheetsDay != null) out.sheetsDay = [1, 2, 3, 4, 5, 6].includes(+h.sheetsDay) ? +h.sheetsDay : 2;
    if (Array.isArray(h.ironing)) out.ironing = [...new Set(h.ironing.map(Number).filter((x) => x >= 0 && x <= 6))];
    if (isObj(h.night)) out.night = { name: clip(h.night.name, 40), from: /^\d{2}:\d{2}$/.test(h.night.from || "") ? h.night.from : "19:00", to: /^\d{2}:\d{2}$/.test(h.night.to || "") ? h.night.to : "06:00" };
    if (Array.isArray(h.weekly)) out.weekly = h.weekly.filter(isObj).slice(0, 40).map((w) => ({ id: clip(w.id, 40) || "w" + hid(), dow: Math.min(Math.max(+w.dow || 1, 0), 6), text: clip(w.text, 200), time: /^\d{2}:\d{2}$/.test(w.time || "") ? w.time : "", mins: Math.min(Math.max(+w.mins || 30, 5), 240) })).filter((w) => w.text);
    await store.setJSON("house", out);
    return json({ ok: true, house: out });
  }
  if (route === "house-ask-save") {
    const it = body.item;
    if (!isObj(it) || !String(it.q || "").trim()) return json({ error: "Bad request" }, 400);
    const asks = (await store.get("house-asks", { type: "json" })) || [];
    asks.push({ id: "h" + hid(), q: clip(it.q, 1500), who: clip(it.who, 40), at: new Date().toISOString(), answer: clip(it.answer, 4000),
      escalate: ["yes", "urgent"].includes(it.escalate) ? it.escalate : "no", toAmir: clip(it.toAmir, 600) });
    await store.setJSON("house-asks", asks.slice(-300));
    return json({ ok: true, asks: asks.slice(-60) });
  }
  if (route === "house-ask-reply") {
    const asks = (await store.get("house-asks", { type: "json" })) || [];
    const it = asks.find((x) => x.id === body.id);
    if (!it) return json({ error: "Not found" }, 404);
    if (body.reply) { it.reply = clip(body.reply, 2000); it.replyBy = clip(body.by, 40); it.replyAt = new Date().toISOString(); }
    if (body.done) it.done = true;
    await store.setJSON("house-asks", asks);
    return json({ ok: true, asks: asks.slice(-60) });
  }

  if (route === "insight") {
    if (!isObj(body.insight)) return json({ error: "Bad request" }, 400);
    await store.setJSON("insight", body.insight);
    return json({ ok: true });
  }

  if (route === "avatar") {
    const settings = { ...DEFAULT_SETTINGS, ...((await store.get("settings", { type: "json" })) || {}) };
    const name = String(body.name || "");
    if (!(settings.people || []).includes(name)) return json({ error: "Unknown person" }, 400);
    settings.avatars = { ...(settings.avatars || {}) };
    if (body.data === null) {
      await store.delete("avatar:" + name);
      delete settings.avatars[name];
    } else {
      const m = /^data:image\/(webp|jpeg|png);base64,(.+)$/.exec(String(body.data || ""));
      if (!m || m[2].length > 400000) return json({ error: "Bad image" }, 400);
      await store.set("avatar:" + name, Buffer.from(m[2], "base64"));
      settings.avatars[name] = Date.now();
    }
    await store.setJSON("settings", settings);
    return json({ ok: true, settings });
  }

  if (route === "settings") {
    if (!isObj(body.settings)) return json({ error: "Bad request" }, 400);
    const cur = (await store.get("settings", { type: "json" })) || DEFAULT_SETTINGS;
    const next = merge({ ...DEFAULT_SETTINGS, ...cur }, body.settings);
    await store.setJSON("settings", next);
    return json({ ok: true, settings: next });
  }

  if (route === "ai") {
    JOB = body.background === true && (body.task === "plan" || body.task === "adultplan") ? { store, origin: new URL(req.url).origin } : null;
    const recipes = (await store.get("recipes", { type: "json" })) || [];
    const library = recipes.map((r) => `${r.id}: ${r.title} [${(r.meals || []).join("/")}]${r.sides?.length ? ` (serve with: ${r.sides.join(", ")})` : ""}${r.freezes ? " (freezes well)" : ""}${r.family ? " (family recipe)" : ""}`).join("\n");
    const analysis = clip(body.analysis, 12000);
    const focus = clip(body.focus, 400);
    const today = DATE_RE.test(body.today || "") ? body.today : new Date().toISOString().slice(0, 10);

    if (body.task === "house-ask") {
      const q = clip(body.q, 1500).trim();
      if (!q) return json({ error: "Type a question first." }, 400);
      const asks = (await store.get("house-asks", { type: "json" })) || [];
      const rules = asks.filter((a) => a.reply).slice(-40).map((a) => `- Q: ${a.q}\n  Amir/Lia: ${a.reply}`).join("\n") || "- none yet";
      const recent = asks.slice(-8).map((a) => `- ${a.who || "?"} asked: ${a.q}\n  helper said: ${a.answer}`).join("\n") || "- none";
      const system = `You are the helper inside "Catherine's Day", the household schedule app for Amir and Lia's home in Dubai. Catherine is the live-in nanny for their daughter Ariadne (16 months, born 18/07/2025). You answer Catherine's questions about what to do and when, so that Amir and Lia are only asked when it is truly needed.
How the house works: every day except Sunday (Catherine's day off) Catherine takes Ariadne to the park from 6:00 to about 8:00 and gives her breakfast at 8:30 (earlier when there is an early class). After breakfast (about 9:00) Lia takes over with Ariadne until about 1 pm, so Catherine does the house jobs then. Catherine takes Ariadne to her activities (about 2 hours out). Catherine cooks Ariadne's food from the plan in Ariadne's Table (the meal app on the same site), cleans the cooking area and does the dishes. Beds are made every morning. Bedsheets and towels are changed once a week. Laundry is done the day before the ironing lady comes. A separate cleaning lady does the cleaning, so cleaning is NOT Catherine's job. Catherine has a 1 hour lunch break. At 19:00 her day with Ariadne is done: someone else takes over for the night until 6:00, and Catherine checks with Amir and Lia whether they need anything from her (for example dinner).
The schedule you are given is the source of truth for times and jobs. Use it to answer "what next", "when do I", and "I'm running late" questions: suggest a sensible re-order of the remaining jobs. Fixed and never moved or used for jobs: the activity times, Ariadne's meals and bath, and Catherine's 1 hour lunch break (it is her rest; never put a job inside it). Use the "Now" time you are given: only re-plan jobs from now on. If something cannot fit, say which job to leave for tomorrow (beds and kitchen never; sheets, laundry and extras can move). Be decisive: ONE clear answer and the next step. For food and recipe questions, answer briefly and tell her the details are in Ariadne's Table (its Ask tab knows the food plan).
Escalate to Amir only when: it needs the parents' authority (spending money, changing a house rule, guests, anything about Ariadne's health), it depends on something only the parents know, or you are genuinely unsure. For any sign of illness, injury, choking or anything urgent: escalate as "urgent", tell her to call Amir or Lia right away, and in an emergency to call 998 (UAE ambulance).
Earlier answers from Amir or Lia (follow them; they are house rules):
${rules}
Write simple, warm, plain English (Catherine's first language may not be English). Times in 24-hour or am/pm as the schedule shows; dates day first.
Reply with ONLY JSON, no markdown: {"answer":"2-6 short sentences, written to the person asking","escalate":"no" or "yes" or "urgent","toAmir":"if escalating: the question for Amir in one sentence, otherwise empty"}`;
      const content = `Now: ${clip(body.now, 40)}. Asked by: ${clip(body.who, 40) || "someone"}.\n\nSchedule:\n${clip(body.schedule, 12000)}\n\nRecent questions:\n${recent}\n\nQuestion: ${q}`;
      return callAI(system, content, 900);
    }

    if (body.task === "ask") {
      const q = clip(body.q, 1500).trim();
      if (!q) return json({ error: "Type a question first." }, 400);
      const [days, settings, asks] = await Promise.all([store.get("days", { type: "json" }), store.get("settings", { type: "json" }), store.get("asks", { type: "json" })]);
      const st = { days: days || {}, recipes, settings: { ...DEFAULT_SETTINGS, ...(settings || {}) } };
      const E = makeEngine(FOODS, () => st);
      const title = (m) => (m?.recipeId && recipes.find((r) => r.id === m.recipeId)?.title) || m?.custom || "nothing planned";
      const line = (k) => { const d = st.days[k] || {}, ms = d.meals || {};
        return `${E.dayTitle(k)} ${k}: ` + E.SLOTS.map(([sl, l]) => `${l}: ${title(ms[sl])}${ms[sl]?.side ? " + " + ms[sl].side : ""}${ms[sl]?.like ? ` (${ms[sl].like})` : ""}`).join("; ") + (d.notes ? ` · notes: ${d.notes}` : ""); };
      const plan = [...Array(10)].map((_, i) => line(E.addDays(today, i - 2))).join("\n");
      const rules = (asks || []).filter((a) => a.reply).slice(-40).map((a) => `- Q: ${a.q}\n  Amir/Lia: ${a.reply}`).join("\n") || "- none yet";
      const recent = (asks || []).slice(-8).map((a) => `- ${a.who || "?"} asked: ${a.q}\n  helper said: ${a.answer}`).join("\n") || "- none";
      const system = `You are the kitchen helper inside Ariadne's Table, the family's toddler meal app. You answer questions from the people caring for Ariadne, mostly Catherine, the live-in nanny, so that Amir (the dad) is only asked when it is truly needed. ${ABOUT}
House rules: each week uses only 2 or 3 different made-ahead items for breakfasts and snacks (the breakfast cookie plus one or two more), so she is not living on frozen food, everything else is fresh fruit or no-cook; lunch and dinner follow the leftovers rhythm (day 1 lunch A, dinner B; day 2 swapped); breakfast alternates spanakopita days with other breakfasts. Recipes marked "freezes well" can go in the freezer. Standard food safety applies (defrost in the fridge, cooked food cooled and frozen within 2 hours, eat frozen cooked food within about 3 months, reheat until steaming hot then cool for her, never refreeze defrosted cooked food).
Facts about her age (16 months, born 18/07/2025) that you must get right: she is past 12 months, so honey and cow's milk in cooking are allowed (honey is only unsafe under 12 months), though added sugar and salt should stay small. Choking-safe cuts still apply. Only state facts you are sure of; never invent a rule. When you don't know what is in the freezer, tell her how to decide (oldest batch first, label and date everything) instead of naming dishes that may not exist.
Decide things yourself whenever a sensible parent would: freezing, defrosting, storage, using up leftovers or freezer food, swapping a planned meal for another from the library or the freezer, portions, timing, substitutions, recipe steps, what to do if she refuses something, what to cook next. Be decisive: give ONE clear answer and the next step, not a list of options. Where it helps, say which app screen to change (e.g. "swap Thursday's snack to broccoli bites in My Week").
Escalate to Amir only when: a decision needs the parents' authority (spending beyond normal groceries, changing a family rule, new foods that are common allergens she has not had before, anything outside food), or the answer depends on something only the parents know, or you are genuinely unsure. For any sign of illness, an allergic reaction, choking, injury, or anything urgent: escalate as "urgent", tell her to call Amir or Lia right away, and in an emergency to call 998 (UAE ambulance).
Earlier answers from Amir or Lia (follow them; they are house rules):
${rules}
Reply with ONLY JSON, no markdown: {"answer":"plain, warm, short (2-6 sentences), written to the person asking","escalate":"no" or "yes" or "urgent","toAmir":"if escalating: the question for Amir in one sentence, otherwise empty"}`;
      const content = `Today is ${today}. Asked by: ${clip(body.who, 40) || "someone"}.\n\nPlan (2 days back to 7 ahead):\n${plan}\n\nRecipe library:\n${library}\n\nRecent questions:\n${recent}\n\nQuestion: ${q}`;
      return callAI(system, content, 900);
    }

    if (body.task === "suggest") {
      const system = `You help a family feed their toddler well. ${ABOUT}
You receive a deterministic nutrition analysis (computed from USDA data and what she actually ate, part by part). Treat its numbers as estimates, never as a diagnosis, and do not invent new numbers. Name the specific foods she skipped when they explain a gap (e.g. "left her carrots on Tuesday, so vitamin A was low").
Then invent ONE new recipe in a texture she likes that fills the biggest gaps, using foods she already accepts as the carrier. Do not repeat a recipe from the library, and do not base it on a recipe listed as resting.
Reply with ONLY JSON, no markdown:
{"summary":"2-3 plain sentences","gaps":[{"what":"short","why":"one line naming the food or meal behind it"}],"recipe":${RECIPE_SHAPE.split("\n")[0]},"covers":"which gaps it fills","when":{"date":"YYYY-MM-DD within the next 4 days after ${today}","slot":"breakfast|lunch|snack|dinner"},"tryNext":["2-3 short ideas, ideally existing library recipes by name"]}
${RECIPE_SHAPE.split("\n").slice(1).join("\n")}`;
      const content = `Today is ${today}.\n\n${analysis}\n\nRecipe library:\n${library}${focus ? `\n\nParent's request: ${focus}` : ""}`;
      return callAI(system, content, 2500);
    }

    if (body.task === "plan") {
      const week = DATE_RE.test(body.weekStart || "") ? body.weekStart : today;
      const system = `You plan a week of toddler meals. ${ABOUT}
Plan breakfast, lunch, snack and dinner for these 7 days: ${weekDays(week)}. Use exactly these weekdays for every weekday rule (Saturday cooking for the weekend and no baking, Sunday is Catherine's day off, and so on), and in "note" name days by these weekdays. Breakfast is fixed: 3 spanakopita triangles every day, which the app fills in itself, so leave "breakfast" out of "days". Snacks come from the library (carrot, pear & prune muffins, pear oat pancakes, avocado toast fingers and similar); at most 2 or 3 different made-ahead snack items a week. Fruit goes into her food (muffins, pancakes, grated pear or apple in her meat) rather than as separate fruit sides. She eats chicken drumsticks, never thighs. Bread and pitta are homemade (never shop-bought), and cooking liquid is the homemade broth (chicken carcass, beef marrow bones, onion, carrot, garlic, bay leaf, allspice), never stock cubes. Follow the parent's request if it says otherwise. By default, lunch and dinner should not repeat breakfast: avoid spanakopita of any kind (ids "spanakopita", "frittata") at lunch or dinner on days when breakfast is spanakopita, unless the parent asks for it. The family can always choose it themselves. Each slot must use a recipe whose meals include that slot (breakfast recipes at breakfast, snack recipes at snack, and so on). Roast chicken with potatoes and sweet potatoes (id "roastchicken") is a family staple: include it once a week as one of the two dishes in a pair. For sides, prefer the names of side recipes in the library, written as plain words exactly as the family would say them (e.g. "broccoli trees"), never with an id or anything in brackets. Mostly use library recipes she has loved or eaten well; avoid ones she keeps rejecting (offer a rejected food again only in a different format). Never use any recipe listed as resting in the analysis. Add exactly 2 or 3 NEW recipes across the week that fill the nutrition gaps in the analysis. Follow the leftovers rhythm strictly: pair the days Mon+Tue, Wed+Thu and Sat+Sun; on the first day of a pair, lunch is dish A and dinner is dish B; on the second day, lunch is B and dinner is A, with the same sides. Friday stands alone: two quick dishes (about 30 minutes each), one for lunch and one for dinner. Protein variety: lunch and dinner on the same day must never be the same protein type (chicken and turkey both count as poultry; beef, lamb, pork, veal, fish, egg and lentils/chickpeas are the others), and avoid the same protein two days running where you can. Time: Catherine also has other work, so keep each day's cooking to about an hour. Saturday cooks the two weekend dishes, so pick quick ones (40 minutes or less each) and put no baking on Saturday (exception: if Saturday breakfast is the no-cook "spanakplain", the breakfast time is used to bake that week's cookies); schedule baking on light days (the leftover days, or Friday). Prefer fresh food: leftovers only the next day. Sunday is Catherine's day off, so everything on Sunday must be cooked on Saturday (the Sat+Sun pair), come from the freezer, or need no cooking; Sunday breakfast is the spanakopita breakfast (just air-fry the frozen triangles) or something made on Saturday, and the Sunday snack is the week's cookie, a freezer snack or fresh fruit. Include oily fish twice, red meat or lentils most days for iron. Every lunch and every dinner must be a complete plate: a protein, a carb (rice, potato, pasta, bread, grains) and a vegetable (hidden veg counts). If the recipe lacks one, add it as the side. When a recipe lists "serve with" sides, include them in the side. A "side" is a short extra such as "orange segments" or "cucumber sticks"; use it for fruit and visible veg. Put new foods at breakfast or lunch, not dinner.
COMPENSATE FIRST: before choosing dishes, read the analysis. Every nutrient under about 70% of target, and every food group eaten on fewer than half the logged days, must be clearly topped up this week, mostly by hiding the missing food inside dishes she reliably eats and by the visible sides, not by serving it alone. Foods she left in the log count as not eaten. Say in "note" which gaps you fixed and how.
VEGETABLES AND VARIETY: the family hides vegetables in her meat (keep doing that), AND every lunch and dinner also gets a vegetable side she can see, even when the main already has veg inside. FEWER CARBS: only ONE starchy side (rice, potatoes, pasta, orzo, bread, pitta) a day across lunch and dinner; the other meal gets vegetables instead. A soup that already has rice, orzo or potato in it counts as that day's carb. Rotate the vegetable sides widely through the week (no vegetable side twice in a row) and prefer a different vegetable from the one hidden in the main. When the log shows she left a vegetable, do NOT drop it: offer it again within the week in a different form (roasted fingers instead of steamed, crispy fries, a fritter or cheesy bite, sticks with a dip). NEW THINGS, GENTLY: she is a picky eater and first of all needs to eat. At most ONE new lunch or dinner dish a week (new to the library, or one she hasn't had in a month); every other lunch and dinner is a dish she already eats well (loved or mostly eaten in the log). Snacks are where to experiment: up to 2 new snack ideas a week. A new side is fine, one at a time, next to a main she loves; never two unfamiliar things on one plate. So "newRecipes" holds at most 1 lunch/dinner recipe and 2 snack recipes (plus a side recipe if one is really needed). The carrot & apple cookies ("carrotoatcookies") are a family favourite: keep them.
SOUPS AND BROTHS: two or three soup days a week (like Lia's week), at lunch and dinner, made with the homemade broth (e.g. "avgolemono", "vealvrasto", "chickenorzosoup", "youvarlakia", "psarosoupa", "beancarrotsoup"), served lukewarm, no bread or pitta with it.
${body.flavourOn === false ? "No flavour of the week this time: keep to the gentle rule above for new things.\n" : `FLAVOUR OF THE WEEK: choose one herb, spice or gentle cuisine for the week (e.g. cumin and coriander, mild Moroccan with cinnamon and apricot, dill and lemon, Greek oregano and lemon, mild Indian with turmeric and cumin, Italian basil and garlic, Lebanese sumac and mint, Japanese-style sesame and mild miso) and weave it through two or three of the week's meals, next to food she already loves, so she meets the wider world of food. Different from the recent flavours listed.${body.flavourChoice ? ` The family has already chosen this week's flavour: ${clip(body.flavourChoice, 120)}. Use exactly that one.` : ""} Keep it healthy and baby friendly: no added salt, sugar or stock cubes, no chilli heat (sweet paprika at most), spices used gently, no whole spices left in (bay leaves, cloves, cardamom pods, peppercorns are removed before serving), fresh herbs chopped very fine, and every texture still soft and safe for her age. Name it in "flavour" and say in "note" where she'll meet it.\n`}${body.allergen ? `ALLERGENS: ${clip(body.allergen, 1200)}\n` : ""}Reply with ONLY JSON, no markdown:
{"note":"one sentence on the thinking behind the week","allergen":"key or empty","allergenDays":["YYYY-MM-DD"],${body.flavourOn === false ? "" : `"flavour":"the flavour of the week, a few words",`}"newRecipes":[{"ref":"new1", ...recipe fields}],"days":[{"date":"YYYY-MM-DD","lunch":{"recipe":"library id or new1","side":""},"snack":{...},"dinner":{...}}]}
Keep the answer short so it arrives quickly: "newRecipes" holds at most ONE recipe (the week's one new dish; everything else comes from the library), "note" is one sentence, and when dinner is the same as lunch leave "dinner" out of that day (the app copies lunch).
Each new recipe has these fields: ${RECIPE_SHAPE}`;
      const base = ((await store.get("settings", { type: "json" })) || {}).baseMenu;
      const baseTxt = base ? `\n\nLIA'S WEEK, THE MODEL TO WORK FROM (from 27/11/2026). This is the week that suits her: before it the menus were varied and good but she got constipated; Lia's week fixed that. Don't copy it. Plan a fresh week in its spirit, the middle ground: the same shape (soups and broth: about 3 soup days, a cup of broth with every lunch and dinner that is not already a soup; plenty of veg; meat with fruit hidden in it; mostly dishes she already eats well and loves), rotating her favourites rather than serving all of them every week, plus ONE new dish. The week's new allergen goes in her afternoon SNACK on two weekdays (never in a lunch or dinner, so a reaction costs only a snack); the new dish is simply a new dish. Lia's week: ${JSON.stringify(base)}` : "";
      const content = `${analysis}${baseTxt}\n\nRecent flavours of the week (don't repeat): ${clip(body.flavours, 300) || "none yet"}\n\nRecipe library (id: title [meals]):\n${library}${focus ? `\n\nParent's request: ${focus}` : ""}`;
      return callAI(system, content, 6000);
    }

    if (body.task === "balance") {
      const week = DATE_RE.test(body.weekStart || "") ? body.weekStart : today;
      const system = `You fine-tune a toddler's meal plan that is ALREADY planned for the week starting ${week}, so it makes up for what her nutrition log shows she is short of. The days are: ${weekDays(week)}. ${ABOUT}
You receive the nutrition analysis of what she actually ate recently (estimates from USDA data and the parts she ate), the planned week, and the recipe library. Look at EVERY nutrient and food group in the analysis (energy, protein, fat, fibre, calcium, iron, zinc, vitamins A, C and D, omega-3, and the protein, vegetable, fruit, grain and dairy groups). Anything under about 70% of target, or a food group she ate on fewer than half the days, is a gap. Foods she left count as not eaten.
Fix the gaps with the smallest changes that keep the family's cooking routine intact:
1. SIDES first: change the side of any meal (a short plain description, e.g. "roasted red pepper strips and wholemeal pitta", "orange segments and squashed blueberries"). Lunch and dinner sides always keep a visible vegetable and a carb. Breakfast and snack sides can carry fruit, dairy or fibre.
2. SNACKS: you may switch a snack to another library snack only if it needs no extra baking (fruit, cheese and other no-cook snacks) or is a made-ahead item already used that week.
3. MAIN DISHES only if a gap can't be fixed with sides and snacks (e.g. iron, zinc, omega-3): swap a library lunch/dinner recipe for another library lunch/dinner recipe, at most 2 swaps. A swap replaces that dish everywhere in the week, which keeps the cook-two-eat-twice rhythm. Never swap to a resting recipe or to one with the same protein as the other meal on those days. Never change breakfast recipes or anything already eaten.
Don't change what is already fine: every change must fix a named gap. List ONLY meals you actually change (never a "keep as planned" entry), at most 14 changes.
Reply with ONLY JSON, no markdown:
{"note":"2-3 plain sentences: what she was short of and what you changed","swaps":[{"from":"recipe id","to":"recipe id","why":"short"}],"changes":[{"date":"YYYY-MM-DD","slot":"breakfast|lunch|snack|dinner","side":"new side or omit","recipe":"snack recipe id or omit","why":"short"}]}`;
      const content = `Today is ${today}.\n\n${analysis}\n\nTHE PLANNED WEEK:\n${clip(body.plan, 6000)}\n\nRecipe library (id: title [meals]):\n${library}`;
      return callAI(system, content, 3500);
    }

    if (body.task === "flavour") {
      const system = `You suggest ONE "flavour of the week" for a toddler's meals: a herb, spice or gentle cuisine the family will weave through two or three of her meals next week, so she meets the wider world of food. ${ABOUT}
It must be healthy and baby friendly: no added salt, sugar or stock cubes, no chilli heat (sweet paprika at most), spices used gently, no whole spices left in, herbs chopped very fine, textures soft and safe. Build it around foods she already loves. Don't repeat any flavour listed as recent or already turned down.
Reply with ONLY JSON, no markdown: {"flavour":"a few words, e.g. Mild Moroccan: cinnamon, cumin & apricot","why":"one plain sentence on what she'll taste and why it suits her","ideas":["2 or 3 short dish ideas using foods she likes"]}`;
      const content = `Recent flavours: ${clip(body.flavours, 300) || "none yet"}\nAlready turned down for this week: ${clip(body.rejected, 300) || "none"}\n\nRecipe library:\n${library}`;
      return callAI(system, content, 500);
    }

    if (body.task === "adultpick") {
      const slot = body.slot === "dinner" ? "dinner" : "lunch";
      const system = `You choose ONE ${slot} for Lia and Amir from their own recipe book. NO VEGETARIAN DAYS: every day needs meat, chicken or fish at lunch or dinner. When lunch is a ladera or any vegetarian dish, dinner MUST be a meat, chicken or fish dish (never another vegetarian one). For dinner, check what lunch is that day in the context. If you pick a ladera, its side is exactly "feta + homemade bread": never add chicken, meat or sausages to it. ${slot === "dinner" ? "Dinner is something quick and fun to make (or a light meal), never a long cook, and never a ladera or vegetable stew: those belong at lunch, so if the week is missing a ladera leave that gap for a lunch and fill another gap now." : "Lunch is the main meal of the day."} Don't repeat a dish already eaten this week, and don't use the same main protein as the other meal that day. Most important: look at THIS WEEK SO FAR and MISSING THIS WEEK, and pick the dish that best fills what the week is missing (a ladera, pulses, a meat-free meal, fish for Lia, red meat or chicken) while staying right for this meal; avoid adding more of anything listed as TOO MUCH. A ladera is a full vegetarian meal: serve it with just feta and homemade bread in "side", never with meat. "why" says what gap it fills. Amir must never eat: ${clip(body.allergies, 300) || "fish, seafood, chickpeas, nuts (almonds are fine)"}; if your pick contains one, choose another (a fish dish is fine only if the book has an Amir version).
Reply with ONLY JSON, no markdown: {"lib":"<id from the book>","side":"optional protein or carb to add","why":"one short line"}`;
      return callAI(system, clip(body.context, 12000), 300);
    }

    if (body.task === "adultplan") {
      const week = DATE_RE.test(body.weekStart || "") ? body.weekStart : today;
      const both = !!body.dinners;
      const system = both ? `You plan LUNCH AND DINNER for Lia and Amir, a healthy, fit couple in Dubai who train regularly. Their menu is their own now, separate from their toddler Ariadne's. Breakfasts are a simple fixed rotation, so you plan lunches and dinners only. Catherine (their nanny) cooks it at home.
The week runs Saturday ${week} to Friday. Plan ONLY the meals listed as EMPTY; leave out every other meal.
THE DIET: balanced, high in protein, clean food. Every meal has a good portion of protein (lean meat, chicken, eggs, Greek yoghurt, feta or halloumi, pulses; fish for Lia only) and plenty of vegetables; carbs are wholegrain or starchy veg (brown rice, wholewheat pasta, bulgur, quinoa, sweet potato, potatoes, homemade bread) and moderate. Clean cooking: grilled, baked, roasted, stewed or braised in olive oil; nothing deep-fried, no cream sauces, no processed or ready-made food.
NO VEGETARIAN DAYS: every day needs meat, chicken or fish at lunch or dinner. When lunch is a ladera or any vegetarian dish, dinner MUST be a meat, chicken or fish dish (never another vegetarian one). 
ONE DISH: a ladera (green beans, peas, okra, artichokes, aubergines, gemista, spanakorizo) or a pulse soup or stew (lentils, beans) is a complete dish on its own. Never add chicken, meat or sausages to it and never put it in the same recipe as a meat dish. If a note or plan lists a ladera together with a meat, they are two separate dishes: give only the one asked for. A ladera is served with "feta + homemade bread" (two separate sides).
LADERA: 2 ladera or vegetable stews a week (lunch only, never dinner), each a full vegetarian meal served with "feta + homemade bread" (two separate sides) in "side" (with Greek yoghurt or eggs on the side for protein if you like), never with meat.
LUNCH is the main cooked meal: protein + vegetable + carb. DINNER is lighter: protein + vegetables or a big salad, little or no carb, quick (under 30 minutes) or that day's lunch leftovers (use the same "lib" as lunch, at most 2 dinners a week). Lentil, bean and chickpea dishes count as protein.
BALANCE across the 14 meals: at least 3 red-meat meals (groups [Beef], [Lamb], [Pork]), at least 3 chicken meals, at most 2 fish meals (Lia only, Amir gets his alternative), at least 1 egg or pulse meal besides the ladera; don't repeat a dish except as planned leftovers; keep CHOSEN meals exactly as they are. Dishes marked [FAV] are their favourites: use several of them, plus other library dishes for variety. Take each dish from their LIBRARY as {"lib":"<id>"}. If the dish lacks its vegetable or (at lunch) its carb, add a simple one in "side" (e.g. "brown rice", "roast sweet potato", "Greek salad", "steamed green beans"); otherwise leave "side" out. Bread is always homemade: write "homemade bread" or "homemade pitta". Sunday is Catherine's day off: Sunday meals are Saturday's leftovers or 15-minute dishes. Never pick toddler-style food.
ALLERGIES: Amir must never eat: ${clip(body.allergies, 300) || "fish, seafood, chickpeas, nuts (almonds are fine)"}. Lia eats everything. If a meal has one of Amir's allergens, add "amir": his own simple alternative for one person {"title":"","ing":[],"method":[]}.
Only if the library has nothing suitable at all may you write a new dish as {"title":"","ing":[],"method":[]}, quantities for two.
Reply with ONLY JSON, no markdown, keep it short:
{"note":"one sentence on the week","days":[{"date":"YYYY-MM-DD","lunch":{"lib":"id","side":"brown rice"},"dinner":{"lib":"id","side":"Greek salad"}}]}` : `You plan the LUNCHES for Lia and Amir, a healthy, fit couple in Dubai, parents of a toddler (Ariadne) whose meals are planned separately. Breakfasts are a simple fixed rotation and dinner is usually leftovers from the fridge, so you plan lunches only.
The week runs Saturday ${week} to Friday. Plan ONLY the lunches listed as EMPTY; leave out every other meal.
FAVOURITES: dishes marked [FAV] are the ones they cook most. Pick most lunches from favourites (about 5 of 7 when there are enough), plus 1 or 2 other library dishes for variety. EVERY LUNCH = a protein + a vegetable + a carb. Take the dish from their LIBRARY as {"lib":"<id>"}. If that dish is missing the carb or the vegetable, add a simple one in "side" (e.g. "brown rice", "roast sweet potato", "Greek salad", "steamed green beans"); otherwise leave "side" out. Bread is always homemade: write "homemade bread" or "homemade pitta". Ladera and vegetable stews are lunches, never dinners. A ladera or vegetable stew is a full vegetarian meal for them: serve it with just "feta + homemade bread" (two separate sides) in "side", never with meat. Lentil, bean and chickpea dishes count as protein. Use at most 2 ladera or vegetable stews a week, at most 2 fish lunches, and at least 2 red-meat lunches (groups [Beef], [Lamb], [Pork]) and 2 poultry lunches (group [Chicken]).
Balance the week: vary the proteins (chicken, beef, lamb, pork, turkey, eggs, halloumi or feta, pulses, and fish for Lia only), don't repeat a dish, and keep CHOSEN lunches exactly as they are. Lunches are cooked at home and their leftovers become dinner, so dishes that keep well (stews, ladera, pies, bakes, soups) are good choices a few times a week. Never pick toddler-style food. Sunday lunch is quick (15 to 25 minutes).
NO VEGETARIAN DAYS: every day needs meat, chicken or fish at lunch or dinner. When lunch is a ladera or any vegetarian dish, dinner MUST be a meat, chicken or fish dish (never another vegetarian one). 
ONE DISH: a ladera (green beans, peas, okra, artichokes, aubergines, gemista, spanakorizo) or a pulse soup or stew (lentils, beans) is a complete dish on its own. Never add chicken, meat or sausages to it and never put it in the same recipe as a meat dish. If a note or plan lists a ladera together with a meat, they are two separate dishes: give only the one asked for. A ladera is served with "feta + homemade bread" (two separate sides).
ALLERGIES: Amir must never eat: ${clip(body.allergies, 300) || "fish, seafood, chickpeas, nuts (almonds are fine)"}. Lia eats everything. If a lunch has one of Amir's allergens, add "amir": his own simple alternative for one person {"title":"","ing":[],"method":[]}.
Only if the library has nothing suitable at all may you write a new lunch as {"title":"","ing":[],"method":[]}, quantities for two.
Overnight oats are never on a Monday: they are made the night before and Catherine is off on Sundays.
Reply with ONLY JSON, no markdown:
{"note":"one sentence on the lunches you picked and why","days":[{"date":"YYYY-MM-DD","lunch":{"lib":"id","side":"brown rice"}}]}`;
      const content = clip(body.context, 40000) || "No details.";
      return callAI(system, content + (focus ? `\n\nRequest from Lia and Amir: ${focus}` : ""), 6000);
    }

    if (body.task === "adultrecipe") {
      const name = clip(body.name, 120).trim();
      const imgs = (Array.isArray(body.images) ? body.images : []).slice(0, 4)
        .filter((x) => typeof x === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(x))
        .map((x) => { const [, type, data] = x.match(/^data:(image\/\w+);base64,(.*)$/); return { type: "image", source: { type: "base64", media_type: type, data } }; });
      if (!name && !imgs.length) return json({ error: "Type the name of the dish first." }, 400);
      const system = `You write home recipes for Lia and Amir, a healthy, fit couple in Dubai. OVEN: write every oven temperature as fan with the no-fan figure in brackets, e.g. "180°C fan (200°C without a fan)". Roast vegetables at 180°C fan (200°C without a fan), never hotter, and give times for that heat. Given the name of a dish they love, write the recipe the way it is really made, a little lighter where that doesn't spoil it (lean meat, good olive oil, plenty of vegetables, wholewheat where it works), and high in protein. Ingredients easy to buy in Dubai supermarkets. Bread and pitta are homemade at home: write "homemade bread" or "homemade pitta" when needed.
NO VEGETARIAN DAYS: every day needs meat, chicken or fish at lunch or dinner. When lunch is a ladera or any vegetarian dish, dinner MUST be a meat, chicken or fish dish (never another vegetarian one). 
ONE DISH: a ladera (green beans, peas, okra, artichokes, aubergines, gemista, spanakorizo) or a pulse soup or stew (lentils, beans) is a complete dish on its own. Never add chicken, meat or sausages to it and never put it in the same recipe as a meat dish. If a note or plan lists a ladera together with a meat, they are two separate dishes: give only the one asked for. A ladera is served with "feta + homemade bread" (two separate sides).
ALLERGIES: Amir must never eat: ${clip(body.allergies, 300) || "fish, seafood, chickpeas, nuts (almonds are fine)"}. If the dish contains any of them, keep it as it is for Lia and add "amir": his own version for one person without them. If you can make the whole dish safe for both without spoiling it (e.g. leave out a nut garnish), do that instead and leave "amir" out.
Quantities for TWO people. Every ingredient line starts with the amount: "200 g wholewheat penne", "2 chicken breasts", "1 onion", "2 tbsp olive oil". Method: 4 to 8 short clear steps. "meals": which of breakfast, lunch, dinner it suits; use "side" for a side dish or side salad, "basic" for a sauce, dressing, spread or frosting.
TITLE AND SIDES: "title" is the main dish only (e.g. "Chicken parma", not "Chicken parma with green beans"). Anything served alongside it (rice, potatoes, salads, greens, dips, bread) goes in "side", items joined with " + " (e.g. "rice + steamed broccoli"). Keep the side ingredients and steps in the recipe as usual.
Reply with ONLY JSON, no markdown:
{"title":"","side":"","meals":["lunch","dinner"],"time":"30 min","ing":[""],"method":[""],"tip":"one short line, optional","amir":{"title":"","ing":[],"method":[]}}`;
      if (imgs.length) return callAI(system + `
FROM PHOTOS: the photos show a recipe (a cookbook page, handwritten card, a screenshot) or a finished dish. Copy a written recipe faithfully, scaled to two people, in grams where you can; keep their wording for the title. If it is only a photo of food, work out a sensible home recipe for it. Allergy rules above still apply.`, [...imgs, { type: "text", text: `Turn this into a recipe for Lia and Amir.${name ? ` It's called: ${name}.` : ""}${focus ? ` Notes: ${focus}` : ""}` }], 3000);
      const have = clip(body.have, 12000);
      const dedupe = have ? `
THEIR RECIPE BOOK ALREADY HAS: ${have}
Never write a dish they already have. If the name is general (like "pasta", "chicken", "soup" or "salad"), choose a different, well-loved dish of that kind that is NOT in their book, and use its proper name as the title. If they name a specific dish they already have, write a clearly different version of it and say in "tip" how it differs.` : "";
      return callAI(system + dedupe, `Dish: ${name}${focus ? `\nNotes: ${focus}` : ""}`, 2500);
    }

    // Lia & Amir send one of their own dishes across to Ariadne's recipe book
    if (body.task === "toddlerize") {
      const src = clip(body.recipe, 6000);
      if (!src) return json({ error: "No recipe received." }, 400);
      const system = `You turn one of Lia and Amir's own grown-up recipes into a recipe for their daughter Ariadne. ${ABOUT}
Keep the dish recognisable, with the same main ingredients and flavours, but make it right for her: no added salt or sugar, gentle spice, her textures (firm pieces she can hold, nothing mushy or saucy; a sauce can coat or be baked in), and the safe cut written into the method. Scale it to a toddler batch (about 4 portions). Keep the title close to theirs. If part of the dish doesn't suit her, change or leave out that part and say so in the tip.
Reply with ONLY JSON, no markdown: {"recipe":${RECIPE_SHAPE}}`;
      return callAI(system, `Lia and Amir's recipe:\n${src}`, 2500);
    }

    if (body.task === "dish") {
      const title = clip(body.title, 160), slot = clip(body.slot, 20), side = clip(body.side, 160);
      if (!title) return json({ error: "Type the dish first." }, 400);
      const system = `The family typed a dish into Ariadne's plan that isn't in their recipes yet. Write the recipe for it, for Ariadne. ${ABOUT}
Keep their name for the dish as the title (tidy the spelling and capitals only). Write a practical home recipe with real quantities in grams and ml, a toddler batch of about 4 portions unless the dish is clearly a single plate (then serves 1). If it is leftovers or a simple assembly (e.g. "leftover chicken from the broth"), say what to use, how much for her portion, how to reheat it safely and how to cut it. No added salt or sugar, gentle spice, her textures and the safe cut in the method. Don't include the sides in the recipe; they are planned separately.
Reply with ONLY JSON, no markdown: {"recipe":${RECIPE_SHAPE}}`;
      return callAI(system, `Dish: ${title}\nMeal: ${slot || "lunch"}${side ? `\nPlanned sides: ${side}` : ""}`, 2500);
    }

    if (body.task === "photo") {
      const imgs = (Array.isArray(body.images) ? body.images : []).slice(0, 4)
        .filter((s) => typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(s))
        .map((s) => {
          const [, type, data] = s.match(/^data:(image\/\w+);base64,(.*)$/);
          return { type: "image", source: { type: "base64", media_type: type, data } };
        });
      if (!imgs.length) return json({ error: "No photo received." }, 400);
      const system = `You turn photos of recipes (a cookbook page, handwritten notes, a screen) or of a finished dish into a structured toddler recipe. ${ABOUT}
Copy the recipe faithfully when it is written down; if it is only a photo of food, work out a sensible home recipe for it. Adapt for a toddler only where safety requires it (no added salt, etc.) and say so in the tip.
Reply with ONLY JSON, no markdown: {"recipe":${RECIPE_SHAPE}}`;
      return callAI(system, [...imgs, { type: "text", text: `Turn this into a recipe for Ariadne.${focus ? ` Note from the family: ${focus}` : ""}` }], 2500);
    }

    return json({ error: "Unknown task" }, 400);
  }

  return json({ error: "Not found" }, 404);
};

export const config = { path: "/api/*" };
