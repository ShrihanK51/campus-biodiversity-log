import type {
  Category,
  DashboardAnalytics,
  DemoAccountInfo,
  HealthResponse,
  IdSuggestion,
  SightingDetail,
  SightingSummary,
  SpeciesDetail,
  SpeciesSummary,
  TokenResponse,
  User,
  VerificationLog,
} from "../types";

const DB_KEY = "cbl_static_demo_db_v1";
const CAMPUS_LAT = 37.4275;
const CAMPUS_LNG = -122.1697;

interface StoredUser extends User {
  password: string;
}

interface StoredSighting {
  id: number;
  observer_id: number;
  species_id: number | null;
  is_unknown: boolean;
  common_name: string;
  scientific_name: string | null;
  category: string;
  submitted_common_name: string;
  submitted_scientific_name: string | null;
  submitted_category: string;
  photo_path: string;
  latitude: number;
  longitude: number;
  public_latitude: number;
  public_longitude: number;
  location_blur_radius_m: number;
  location_name: string | null;
  observed_at: string;
  notes: string | null;
  is_sensitive: boolean;
  status: "pending" | "needs_id" | "verified" | "corrected" | "rejected";
  verified_by: number | null;
  verified_at: string | null;
  verifier_note: string | null;
  is_demo: boolean;
  created_at: string;
}

interface StoredSpecies {
  id: number;
  slug: string;
  common_name: string;
  scientific_name: string | null;
  category: string;
  conservation_status: string | null;
  is_sensitive: boolean;
  description: string | null;
  habitat_notes: string | null;
  is_demo: boolean;
}

interface StaticDemoDb {
  nextUserId: number;
  nextSpeciesId: number;
  nextSightingId: number;
  nextSuggestionId: number;
  nextLogId: number;
  users: StoredUser[];
  species: StoredSpecies[];
  sightings: StoredSighting[];
  suggestions: IdSuggestion[];
  logs: VerificationLog[];
}

export class StaticApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const DEMO_ACCOUNTS: (DemoAccountInfo & { id: number })[] = [
  {
    id: 1,
    label: "Demo Student (Fake)",
    name: "Maya Lin [DEMO]",
    email: "demo.student@campus.example",
    password: "DemoStudent123!",
    role: "student",
    note: "Clearly labelled fake student account for logging sightings and suggesting IDs.",
  },
  {
    id: 2,
    label: "Demo Peer Student (Fake)",
    name: "Liam Patel [DEMO]",
    email: "demo.peer@campus.example",
    password: "DemoStudent123!",
    role: "student",
    note: "Second fake student account for testing Unknown ID suggestions across users.",
  },
  {
    id: 3,
    label: "Demo Verifier (Fake)",
    name: "Dr. Elena Vance [DEMO]",
    email: "demo.verifier@campus.example",
    password: "DemoVerifier123!",
    role: "verifier",
    note: "Clearly labelled fake verifier account for approving, correcting, and protecting sightings.",
  },
];

function demoAsset(filename: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}demo/${filename}`;
}

function slugify(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "species"
  );
}

function computePublicCoords(
  lat: number,
  lng: number,
  sensitive: boolean
): { pubLat: number; pubLng: number; blurM: number } {
  if (!sensitive) {
    return { pubLat: Number(lat.toFixed(6)), pubLng: Number(lng.toFixed(6)), blurM: 0 };
  }
  const grid = 0.0028;
  const cellLat = Math.round(lat / grid) * grid;
  const cellLng = Math.round(lng / grid) * grid;
  // Deterministic hash based on grid cell
  const str = `${cellLat.toFixed(5)}:${cellLng.toFixed(5)}`;
  let h1 = 2166136261;
  let h2 = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h1 ^= str.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
    h2 ^= str.charCodeAt(str.length - 1 - i);
    h2 = Math.imul(h2, 16777619);
  }
  const u1 = ((h1 >>> 0) % 10000) / 10000;
  const u2 = ((h2 >>> 0) % 10000) / 10000;
  return {
    pubLat: Number((cellLat + (u1 - 0.5) * 0.0014).toFixed(5)),
    pubLng: Number((cellLng + (u2 - 0.5) * 0.0014).toFixed(5)),
    blurM: 300,
  };
}

function relDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function createInitialDb(): StaticDemoDb {
  const nowIso = new Date().toISOString();
  const users: StoredUser[] = DEMO_ACCOUNTS.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    password: a.password,
    role: a.role,
    is_demo: true,
    created_at: nowIso,
  }));

  const species: StoredSpecies[] = [
    {
      id: 1,
      slug: "crimson-campus-orchid-demo",
      common_name: "Crimson Campus Orchid [DEMO]",
      scientific_name: "Epipactis campus-fictilis",
      category: "plant",
      conservation_status: "Endangered (Demo)",
      is_sensitive: true,
      description: "[DEMO / FAKE DATA] Rare terrestrial orchid simulated to demonstrate sensitive species location masking.",
      habitat_notes: "Shaded damp woodland edge near fictional campus creek.",
      is_demo: true,
    },
    {
      id: 2,
      slug: "silver-tufted-screech-owl-demo",
      common_name: "Silver-tufted Screech Owl [DEMO]",
      scientific_name: "Megascops fictionalis",
      category: "bird",
      conservation_status: "Vulnerable (Demo)",
      is_sensitive: true,
      description: "[DEMO / FAKE DATA] Nocturnal cavity-nesting owl simulated with masked nesting coordinates.",
      habitat_notes: "Old-growth hollow oaks in fictional quiet reserve.",
      is_demo: true,
    },
    {
      id: 3,
      slug: "oakridge-monarch-butterfly-demo",
      common_name: "Oakridge Monarch Butterfly [DEMO]",
      scientific_name: "Danaus plexippus",
      category: "insect",
      conservation_status: "Near Threatened (Demo)",
      is_sensitive: false,
      description: "[DEMO / FAKE DATA] Pollinator recorded around campus milkweed patches.",
      habitat_notes: "Sunny pollinator garden beds and meadow paths.",
      is_demo: true,
    },
    {
      id: 4,
      slug: "golden-ginkgo-demo",
      common_name: "Golden Ginkgo [DEMO]",
      scientific_name: "Ginkgo biloba",
      category: "plant",
      conservation_status: "Least Concern (Demo)",
      is_sensitive: false,
      description: "[DEMO / FAKE DATA] Ornamental deciduous campus tree with distinctive fan-shaped leaves.",
      habitat_notes: "Central quad walkway and science courtyard.",
      is_demo: true,
    },
    {
      id: 5,
      slug: "meadow-red-fox-demo",
      common_name: "Meadow Red Fox [DEMO]",
      scientific_name: "Vulpes vulpes",
      category: "mammal",
      conservation_status: "Least Concern (Demo)",
      is_sensitive: false,
      description: "[DEMO / FAKE DATA] Crepuscular campus mammal occasionally spotted near the athletic perimeter.",
      habitat_notes: "Grassy hedgerows and dusk lawn margins.",
      is_demo: true,
    },
    {
      id: 6,
      slug: "sunlit-pond-terrapin-demo",
      common_name: "Sunlit Pond Terrapin [DEMO]",
      scientific_name: "Chrysemys picta",
      category: "reptile",
      conservation_status: "Least Concern (Demo)",
      is_sensitive: false,
      description: "[DEMO / FAKE DATA] Basking freshwater turtle frequently observed on campus pond logs.",
      habitat_notes: "South reflection pond shoreline and sunny rocks.",
      is_demo: true,
    },
    {
      id: 7,
      slug: "scarlet-cup-mushroom-demo",
      common_name: "Scarlet Cup Mushroom [DEMO]",
      scientific_name: "Sarcoscypha coccinea",
      category: "fungi",
      conservation_status: "Least Concern (Demo)",
      is_sensitive: false,
      description: "[DEMO / FAKE DATA] Bright crimson saprotrophic fungus on damp fallen branches.",
      habitat_notes: "Moist shaded leaf litter under campus maples.",
      is_demo: true,
    },
  ];

  const spById = new Map(species.map((s) => [s.id, s]));
  const rawSpecs: Array<{
    id: number;
    observer_id: number;
    species_id: number | null;
    is_unknown: boolean;
    common_name: string;
    scientific_name: string | null;
    category: string;
    submitted_common_name?: string;
    submitted_scientific_name?: string | null;
    submitted_category?: string;
    photo: string;
    dlat: number;
    dlng: number;
    location_name: string;
    daysAgo: number;
    notes: string;
    is_sensitive: boolean;
    status: StoredSighting["status"];
    verifier_note?: string | null;
  }> = [
    { id: 1, observer_id: 1, species_id: 4, is_unknown: false, common_name: "Golden Ginkgo [DEMO]", scientific_name: "Ginkgo biloba", category: "plant", photo: "demo_ginkgo_1.png", dlat: 0.0012, dlng: -0.0015, location_name: "Main Quad Walkway (Demo)", daysAgo: 195, notes: "[DEMO / FAKE] Young ginkgo sapling showing bright green fan leaves.", is_sensitive: false, status: "verified" },
    { id: 2, observer_id: 2, species_id: 6, is_unknown: false, common_name: "Sunlit Pond Terrapin [DEMO]", scientific_name: "Chrysemys picta", category: "reptile", photo: "demo_terrapin_1.png", dlat: -0.0021, dlng: 0.0018, location_name: "Reflection Pond East Bank (Demo)", daysAgo: 175, notes: "[DEMO / FAKE] Two terrapins basking on a submerged willow log.", is_sensitive: false, status: "verified" },
    { id: 3, observer_id: 1, species_id: 3, is_unknown: false, common_name: "Oakridge Monarch Butterfly [DEMO]", scientific_name: "Danaus plexippus", category: "insect", photo: "demo_monarch_1.png", dlat: 0.0024, dlng: 0.0022, location_name: "Pollinator Garden Bed 3 (Demo)", daysAgo: 148, notes: "[DEMO / FAKE] Feeding on butterfly weed nectar for ~5 minutes.", is_sensitive: false, status: "verified" },
    { id: 4, observer_id: 2, species_id: 5, is_unknown: false, common_name: "Meadow Red Fox [DEMO]", scientific_name: "Vulpes vulpes", category: "mammal", photo: "demo_fox_1.png", dlat: -0.0028, dlng: -0.0024, location_name: "West Meadow Hedgerow (Demo)", daysAgo: 125, notes: "[DEMO / FAKE] Observed trotting along hedgerow at dusk.", is_sensitive: false, status: "verified" },
    { id: 5, observer_id: 1, species_id: 1, is_unknown: false, common_name: "Crimson Campus Orchid [DEMO]", scientific_name: "Epipactis campus-fictilis", category: "plant", photo: "demo_orchid_1.png", dlat: 0.0031, dlng: -0.0033, location_name: "Secret Creek Ravine Marker 4 (Demo)", daysAgo: 112, notes: "[DEMO / FAKE] Sensitive flowering stem photographed from existing trail.", is_sensitive: true, status: "verified" },
    { id: 6, observer_id: 1, species_id: 7, is_unknown: false, common_name: "Scarlet Cup Mushroom [DEMO]", scientific_name: "Sarcoscypha coccinea", category: "fungi", photo: "demo_fungi_1.png", dlat: 0.0008, dlng: -0.0029, location_name: "North Maple Grove (Demo)", daysAgo: 92, notes: "[DEMO / FAKE] Cluster of 4 bright red cups on decaying twig.", is_sensitive: false, status: "verified" },
    { id: 7, observer_id: 2, species_id: 2, is_unknown: false, common_name: "Silver-tufted Screech Owl [DEMO]", scientific_name: "Megascops fictionalis", category: "bird", photo: "demo_owl_1.png", dlat: -0.0014, dlng: 0.0036, location_name: "Old Hollow Oak 12 (Demo)", daysAgo: 78, notes: "[DEMO / FAKE] Sensitive roosting pair observed with binoculars.", is_sensitive: true, status: "verified" },
    { id: 8, observer_id: 2, species_id: 3, is_unknown: false, common_name: "Oakridge Monarch Butterfly [DEMO]", scientific_name: "Danaus plexippus", category: "insect", photo: "demo_monarch_2.png", dlat: 0.0019, dlng: 0.0014, location_name: "Science Courtyard Planters (Demo)", daysAgo: 64, notes: "[DEMO / FAKE] Fresh wings, perched on lavender spikes.", is_sensitive: false, status: "verified" },
    { id: 9, observer_id: 1, species_id: 4, is_unknown: false, common_name: "Golden Ginkgo [DEMO]", scientific_name: "Ginkgo biloba", category: "plant", submitted_common_name: "Yellow Fan Maple [DEMO]", submitted_scientific_name: "Acer palmatum", submitted_category: "plant", photo: "demo_corrected_1.png", dlat: 0.0005, dlng: 0.0007, location_name: "Library Lawn South (Demo)", daysAgo: 49, notes: "[DEMO / FAKE] Originally logged as a maple; corrected by verifier due to dichotomous venation.", is_sensitive: false, status: "corrected", verifier_note: "[DEMO] Corrected from Yellow Fan Maple to Golden Ginkgo based on fan-shaped leaf venation." },
    { id: 10, observer_id: 1, species_id: 6, is_unknown: false, common_name: "Sunlit Pond Terrapin [DEMO]", scientific_name: "Chrysemys picta", category: "reptile", photo: "demo_terrapin_2.png", dlat: -0.0018, dlng: 0.0021, location_name: "Reflection Pond Footbridge (Demo)", daysAgo: 38, notes: "[DEMO / FAKE] Juvenile terrapin swimming near lily pads.", is_sensitive: false, status: "verified" },
    { id: 11, observer_id: 2, species_id: 7, is_unknown: false, common_name: "Scarlet Cup Mushroom [DEMO]", scientific_name: "Sarcoscypha coccinea", category: "fungi", photo: "demo_fungi_2.png", dlat: 0.0015, dlng: -0.0021, location_name: "Botanical Trail Mile 0.2 (Demo)", daysAgo: 24, notes: "[DEMO / FAKE] Fresh fruiting bodies after overnight rain.", is_sensitive: false, status: "verified" },
    { id: 12, observer_id: 2, species_id: 1, is_unknown: false, common_name: "Crimson Campus Orchid [DEMO]", scientific_name: "Epipactis campus-fictilis", category: "plant", photo: "demo_orchid_2.png", dlat: 0.0029, dlng: -0.0031, location_name: "Ravine Ridge Marker 7 (Demo)", daysAgo: 16, notes: "[DEMO / FAKE] Second patch of sensitive orchid spotted along ridge.", is_sensitive: true, status: "verified" },
    { id: 13, observer_id: 1, species_id: 5, is_unknown: false, common_name: "Meadow Red Fox [DEMO]", scientific_name: "Vulpes vulpes", category: "mammal", photo: "demo_pending_fox.png", dlat: -0.0022, dlng: -0.0019, location_name: "South Athletic Field Edge (Demo)", daysAgo: 9, notes: "[DEMO / FAKE] Pending verifier confirmation — spotted near compost enclosure.", is_sensitive: false, status: "pending" },
    { id: 14, observer_id: 1, species_id: null, is_unknown: true, common_name: "Unknown", scientific_name: null, category: "insect", photo: "demo_unknown_1.png", dlat: 0.0011, dlng: 0.0027, location_name: "Greenhouse Apron (Demo)", daysAgo: 6, notes: "[DEMO / FAKE] Unknown orange-and-black pollinator on milkweed; looking for ID confirmation.", is_sensitive: false, status: "needs_id" },
    { id: 15, observer_id: 2, species_id: null, is_unknown: true, common_name: "Unknown", scientific_name: null, category: "fungi", photo: "demo_unknown_2.png", dlat: -0.0007, dlng: -0.0011, location_name: "Engineering Courtyard Mulch (Demo)", daysAgo: 3, notes: "[DEMO / FAKE] Unknown bright red cup-shaped fungus growing on damp woodchips.", is_sensitive: false, status: "needs_id" },
    { id: 16, observer_id: 1, species_id: null, is_unknown: true, common_name: "Unknown", scientific_name: null, category: "bird", photo: "demo_unknown_3.png", dlat: -0.0016, dlng: 0.0031, location_name: "East Oak Grove (Demo)", daysAgo: 1, notes: "[DEMO / FAKE] Unknown small gray owl heard calling at twilight in oak canopy.", is_sensitive: true, status: "needs_id" },
  ];

  const sightings: StoredSighting[] = rawSpecs.map((item) => {
    const sp = item.species_id ? spById.get(item.species_id) : undefined;
    const effectiveSensitive = Boolean(item.is_sensitive || sp?.is_sensitive);
    const lat = CAMPUS_LAT + item.dlat;
    const lng = CAMPUS_LNG + item.dlng;
    const { pubLat, pubLng, blurM } = computePublicCoords(lat, lng, effectiveSensitive);
    const isReviewed = item.status === "verified" || item.status === "corrected";
    return {
      id: item.id,
      observer_id: item.observer_id,
      species_id: item.species_id,
      is_unknown: item.is_unknown,
      common_name: item.common_name,
      scientific_name: item.scientific_name,
      category: item.category,
      submitted_common_name: item.submitted_common_name ?? item.common_name,
      submitted_scientific_name:
        item.submitted_scientific_name !== undefined
          ? item.submitted_scientific_name
          : item.scientific_name,
      submitted_category: item.submitted_category ?? item.category,
      photo_path: demoAsset(item.photo),
      latitude: lat,
      longitude: lng,
      public_latitude: pubLat,
      public_longitude: pubLng,
      location_blur_radius_m: blurM,
      location_name: item.location_name,
      observed_at: relDate(item.daysAgo),
      notes: item.notes,
      is_sensitive: effectiveSensitive,
      status: item.status,
      verified_by: isReviewed ? 3 : null,
      verified_at: isReviewed ? nowIso : null,
      verifier_note: item.verifier_note ?? null,
      is_demo: true,
      created_at: nowIso,
    };
  });

  const suggestions: IdSuggestion[] = [
    {
      id: 1,
      sighting_id: 14,
      suggested_by: 2,
      suggester_name: "Liam Patel [DEMO]",
      suggested_common_name: "Oakridge Monarch Butterfly [DEMO]",
      suggested_scientific_name: "Danaus plexippus",
      suggested_category: "insect",
      rationale: "[DEMO] Distinct black wing veins and white margin spots visible on milkweed.",
      status: "open",
      reviewed_by: null,
      reviewer_name: null,
      reviewed_at: null,
      created_at: nowIso,
    },
    {
      id: 2,
      sighting_id: 15,
      suggested_by: 1,
      suggester_name: "Maya Lin [DEMO]",
      suggested_common_name: "Scarlet Cup Mushroom [DEMO]",
      suggested_scientific_name: "Sarcoscypha coccinea",
      suggested_category: "fungi",
      rationale: "[DEMO] Bright crimson cup interior growing on buried hardwood twigs.",
      status: "open",
      reviewed_by: null,
      reviewer_name: null,
      reviewed_at: null,
      created_at: nowIso,
    },
  ];

  const logs: VerificationLog[] = [
    {
      id: 1,
      sighting_id: 9,
      actor_id: 3,
      actor_name: "Dr. Elena Vance [DEMO]",
      action: "corrected",
      previous_values: { common_name: "Yellow Fan Maple [DEMO]", scientific_name: "Acer palmatum", category: "plant" },
      new_values: { common_name: "Golden Ginkgo [DEMO]", scientific_name: "Ginkgo biloba", category: "plant" },
      note: "[DEMO] Corrected from Yellow Fan Maple to Golden Ginkgo based on fan-shaped leaf venation.",
      created_at: nowIso,
    },
  ];

  return {
    nextUserId: 4,
    nextSpeciesId: 8,
    nextSightingId: 17,
    nextSuggestionId: 3,
    nextLogId: 2,
    users,
    species,
    sightings,
    suggestions,
    logs,
  };
}

function loadDb(): StaticDemoDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      return JSON.parse(raw) as StaticDemoDb;
    }
  } catch {
    // ignore corrupted storage
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: StaticDemoDb): void {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function getCurrentUser(db: StaticDemoDb): StoredUser | null {
  const token = localStorage.getItem("cbl_access_token");
  if (!token || !token.startsWith("static_demo_user_")) return null;
  const uid = Number(token.replace("static_demo_user_", ""));
  return db.users.find((u) => u.id === uid) ?? null;
}

function requireUser(db: StaticDemoDb): StoredUser {
  const user = getCurrentUser(db);
  if (!user) throw new StaticApiError("Authentication required.", 401);
  return user;
}

function requireVerifier(db: StaticDemoDb): StoredUser {
  const user = requireUser(db);
  if (user.role !== "verifier") throw new StaticApiError("Verifier role is required for this action.", 403);
  return user;
}

function serializeSummary(db: StaticDemoDb, s: StoredSighting): SightingSummary {
  const observer = db.users.find((u) => u.id === s.observer_id);
  const sp = s.species_id ? db.species.find((item) => item.id === s.species_id) : undefined;
  const sensitive = Boolean(s.is_sensitive || sp?.is_sensitive);
  const sugCount = db.suggestions.filter((sug) => sug.sighting_id === s.id).length;

  return {
    id: s.id,
    observer_id: s.observer_id,
    observer_name: observer?.name ?? "Unknown observer",
    species_id: s.species_id,
    species_slug: sp?.slug ?? null,
    is_unknown: s.is_unknown,
    common_name: s.common_name,
    scientific_name: s.scientific_name,
    category: s.category as Category,
    photo_path: s.photo_path,
    latitude: sensitive ? s.public_latitude : s.latitude,
    longitude: sensitive ? s.public_longitude : s.longitude,
    location_blur_radius_m: sensitive ? s.location_blur_radius_m || 300 : 0,
    location_hidden: sensitive,
    location_name: sensitive ? "Protected Campus Zone (Location Hidden)" : s.location_name,
    observed_at: s.observed_at,
    notes: s.notes,
    status: s.status,
    verifier_note: s.verifier_note,
    verified_at: s.verified_at,
    is_demo: s.is_demo,
    suggestion_count: sugCount,
    created_at: s.created_at,
  };
}

function serializeDetail(db: StaticDemoDb, s: StoredSighting): SightingDetail {
  const base = serializeSummary(db, s);
  const verifier = s.verified_by ? db.users.find((u) => u.id === s.verified_by) : undefined;
  const suggestions = db.suggestions
    .filter((sug) => sug.sighting_id === s.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const logs = db.logs
    .filter((l) => l.sighting_id === s.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    ...base,
    submitted_common_name: s.submitted_common_name,
    submitted_scientific_name: s.submitted_scientific_name,
    submitted_category: s.submitted_category,
    verifier_name: verifier?.name ?? null,
    suggestions,
    logs,
  };
}

function findOrCreateSpecies(
  db: StaticDemoDb,
  commonName: string,
  scientificName: string | null,
  category: string
): StoredSpecies {
  const cleanedCommon = commonName.trim();
  const cleanedSci = scientificName && scientificName.trim() ? scientificName.trim() : null;
  const existing = db.species.find(
    (sp) => sp.common_name.toLowerCase() === cleanedCommon.toLowerCase()
  );
  if (existing) {
    if (cleanedSci && !existing.scientific_name) existing.scientific_name = cleanedSci;
    return existing;
  }

  const baseSlug = slugify(cleanedCommon);
  let slug = baseSlug;
  let idx = 2;
  while (db.species.some((sp) => sp.slug === slug)) {
    slug = `${baseSlug}-${idx}`;
    idx += 1;
  }
  const created: StoredSpecies = {
    id: db.nextSpeciesId++,
    slug,
    common_name: cleanedCommon,
    scientific_name: cleanedSci,
    category,
    conservation_status: null,
    is_sensitive: false,
    description: null,
    habitat_notes: null,
    is_demo: false,
  };
  db.species.push(created);
  return created;
}

function syncPublicCoords(db: StaticDemoDb, s: StoredSighting): void {
  const sp = s.species_id ? db.species.find((item) => item.id === s.species_id) : undefined;
  const sensitive = Boolean(s.is_sensitive || sp?.is_sensitive);
  const { pubLat, pubLng, blurM } = computePublicCoords(s.latitude, s.longitude, sensitive);
  s.is_sensitive = sensitive;
  s.public_latitude = pubLat;
  s.public_longitude = pubLng;
  s.location_blur_radius_m = blurM;
}

async function fileToStrippedDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.78);
}

function filterSightings(db: StaticDemoDb, params: URLSearchParams, excludeRejectedDefault: boolean): StoredSighting[] {
  const category = params.get("category")?.trim().toLowerCase() || "";
  const status = params.get("status")?.trim().toLowerCase() || "";
  const isUnknown = params.get("is_unknown");
  const search = params.get("search")?.trim().toLowerCase() || "";
  const speciesSlug = params.get("species_slug")?.trim().toLowerCase() || "";
  const dateFrom = params.get("date_from") || "";
  const dateTo = params.get("date_to") || "";

  return db.sightings.filter((row) => {
    if (category && row.category !== category) return false;
    if (status) {
      if (row.status !== status) return false;
    } else if (excludeRejectedDefault && row.status === "rejected") {
      return false;
    }
    if (isUnknown === "true" && !row.is_unknown) return false;
    if (isUnknown === "false" && row.is_unknown) return false;
    if (dateFrom && row.observed_at < dateFrom) return false;
    if (dateTo && row.observed_at > dateTo) return false;
    if (speciesSlug) {
      const sp = row.species_id ? db.species.find((item) => item.id === row.species_id) : null;
      if (!sp || sp.slug !== speciesSlug) return false;
    }
    if (search) {
      const hay = `${row.common_name} ${row.scientific_name || ""} ${row.notes || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

function buildSpeciesSummary(db: StaticDemoDb, sp: StoredSpecies): SpeciesSummary {
  const active = db.sightings
    .filter((s) => s.species_id === sp.id && s.status !== "rejected")
    .sort((a, b) => b.observed_at.localeCompare(a.observed_at));
  const verified = active.filter((s) => s.status === "verified" || s.status === "corrected");
  return {
    id: sp.id,
    slug: sp.slug,
    common_name: sp.common_name,
    scientific_name: sp.scientific_name,
    category: sp.category,
    conservation_status: sp.conservation_status,
    is_sensitive: sp.is_sensitive,
    description: sp.description,
    habitat_notes: sp.habitat_notes,
    is_demo: sp.is_demo,
    sighting_count: active.length,
    verified_count: verified.length,
    latest_observed_at: active[0]?.observed_at ?? null,
    cover_photo_path: active[0]?.photo_path ?? null,
  };
}

export function buildStaticDemoCsv(queryString: string): string {
  const db = loadDb();
  const params = new URLSearchParams(queryString);
  const rows = filterSightings(db, params, true).sort((a, b) =>
    b.observed_at.localeCompare(a.observed_at)
  );
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    let str = String(v);
    if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const header = [
    "id",
    "common_name",
    "scientific_name",
    "category",
    "status",
    "is_unknown",
    "observed_at",
    "observer_name",
    "location_hidden",
    "location_blur_radius_m",
    "latitude",
    "longitude",
    "location_name",
    "notes",
    "verifier_note",
    "is_demo",
  ].join(",");

  const lines = rows.map((row) => {
    const s = serializeSummary(db, row);
    return [
      s.id,
      esc(s.common_name),
      esc(s.scientific_name),
      esc(s.category),
      esc(s.status),
      s.is_unknown ? "true" : "false",
      s.observed_at,
      esc(s.observer_name),
      s.location_hidden ? "true" : "false",
      s.location_blur_radius_m,
      s.latitude,
      s.longitude,
      esc(s.location_name),
      esc(s.notes),
      esc(s.verifier_note),
      s.is_demo ? "true" : "false",
    ].join(",");
  });

  return [header, ...lines].join("\r\n");
}

export async function handleStaticDemoRequest<T>(
  rawPath: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const url = new URL(rawPath, "http://localhost");
  const pathname = url.pathname;
  const params = url.searchParams;
  const db = loadDb();

  if (pathname === "/api/health" && method === "GET") {
    const res: HealthResponse = {
      status: "ok",
      database: "browser-demo-mode",
      campus_name: "Oakridge Demo Campus (Fictional)",
      campus_center_lat: CAMPUS_LAT,
      campus_center_lng: CAMPUS_LNG,
      counts: {
        users: db.users.length,
        species: db.species.length,
        sightings: db.sightings.length,
      },
    };
    return res as T;
  }

  if (pathname === "/api/auth/demo-accounts" && method === "GET") {
    return DEMO_ACCOUNTS.map(({ id: _id, ...rest }) => rest) as T;
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const body = JSON.parse(String(options.body || "{}")) as { email?: string; password?: string };
    const email = (body.email || "").trim().toLowerCase();
    const user = db.users.find((u) => u.email === email && u.password === body.password);
    if (!user) throw new StaticApiError("Incorrect email or password.", 401);
    const { password: _pw, ...userOut } = user;
    const res: TokenResponse = {
      access_token: `static_demo_user_${user.id}`,
      token_type: "bearer",
      user: userOut,
    };
    return res as T;
  }

  if (pathname === "/api/auth/register" && method === "POST") {
    const body = JSON.parse(String(options.body || "{}")) as {
      name?: string;
      email?: string;
      password?: string;
    };
    const email = (body.email || "").trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      throw new StaticApiError("An account with this email already exists.", 409);
    }
    const created: StoredUser = {
      id: db.nextUserId++,
      name: (body.name || "").trim(),
      email,
      password: body.password || "",
      role: "student",
      is_demo: false,
      created_at: new Date().toISOString(),
    };
    db.users.push(created);
    saveDb(db);
    const { password: _pw, ...userOut } = created;
    return {
      access_token: `static_demo_user_${created.id}`,
      token_type: "bearer",
      user: userOut,
    } as T;
  }

  if (pathname === "/api/auth/me" && method === "GET") {
    const user = requireUser(db);
    const { password: _pw, ...userOut } = user;
    return userOut as T;
  }

  if (pathname === "/api/sightings" && method === "GET") {
    const rows = filterSightings(db, params, false).sort((a, b) =>
      b.observed_at.localeCompare(a.observed_at)
    );
    const limit = Number(params.get("limit") || 200);
    return rows.slice(0, limit).map((r) => serializeSummary(db, r)) as T;
  }

  if (pathname === "/api/sightings" && method === "POST") {
    const user = requireUser(db);
    const fd = options.body as FormData;
    const photo = fd.get("photo") as File | null;
    if (!photo) throw new StaticApiError("Photo is required.", 400);
    const photoUrl = await fileToStrippedDataUrl(photo);
    const isUnknown = fd.get("is_unknown") === "true";
    const category = String(fd.get("category") || "plant").toLowerCase();
    const rawCommon = String(fd.get("common_name") || "").trim();
    const rawSci = String(fd.get("scientific_name") || "").trim() || null;
    const lat = Number(fd.get("latitude") || CAMPUS_LAT);
    const lng = Number(fd.get("longitude") || CAMPUS_LNG);
    const locName = String(fd.get("location_name") || "").trim() || null;
    const observedAt = String(fd.get("observed_at") || new Date().toISOString().slice(0, 10));
    const notes = String(fd.get("notes") || "").trim() || null;

    let species: StoredSpecies | null = null;
    let displayCommon = "Unknown";
    let displaySci: string | null = null;
    let status: StoredSighting["status"] = "needs_id";
    let effectiveSensitive = false;

    if (!isUnknown) {
      if (rawCommon.length < 2) throw new StaticApiError("Common name is required.", 422);
      species = findOrCreateSpecies(db, rawCommon, rawSci, category);
      displayCommon = species.common_name;
      displaySci = rawSci || species.scientific_name;
      status = "pending";
      effectiveSensitive = species.is_sensitive;
    }

    const { pubLat, pubLng, blurM } = computePublicCoords(lat, lng, effectiveSensitive);
    const sighting: StoredSighting = {
      id: db.nextSightingId++,
      observer_id: user.id,
      species_id: species?.id ?? null,
      is_unknown: isUnknown,
      common_name: displayCommon,
      scientific_name: displaySci,
      category,
      submitted_common_name: displayCommon,
      submitted_scientific_name: displaySci,
      submitted_category: category,
      photo_path: photoUrl,
      latitude: lat,
      longitude: lng,
      public_latitude: pubLat,
      public_longitude: pubLng,
      location_blur_radius_m: blurM,
      location_name: locName,
      observed_at: observedAt,
      notes,
      is_sensitive: effectiveSensitive,
      status,
      verified_by: null,
      verified_at: null,
      verifier_note: null,
      is_demo: false,
      created_at: new Date().toISOString(),
    };
    db.sightings.push(sighting);
    saveDb(db);
    return serializeDetail(db, sighting) as T;
  }

  const sugMatch = pathname.match(/^\/api\/sightings\/(\d+)\/suggestions$/);
  if (sugMatch && method === "POST") {
    const user = requireUser(db);
    const sid = Number(sugMatch[1]);
    const sighting = db.sightings.find((s) => s.id === sid);
    if (!sighting) throw new StaticApiError("Sighting not found.", 404);
    const body = JSON.parse(String(options.body || "{}")) as {
      suggested_common_name: string;
      suggested_scientific_name?: string | null;
      suggested_category: string;
      rationale?: string | null;
    };
    const sug: IdSuggestion = {
      id: db.nextSuggestionId++,
      sighting_id: sid,
      suggested_by: user.id,
      suggester_name: user.name,
      suggested_common_name: body.suggested_common_name.trim(),
      suggested_scientific_name: body.suggested_scientific_name?.trim() || null,
      suggested_category: body.suggested_category,
      rationale: body.rationale?.trim() || null,
      status: "open",
      reviewed_by: null,
      reviewer_name: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
    };
    db.suggestions.push(sug);
    saveDb(db);
    return sug as T;
  }

  const detailMatch = pathname.match(/^\/api\/sightings\/(\d+)$/);
  if (detailMatch && method === "GET") {
    const sid = Number(detailMatch[1]);
    const sighting = db.sightings.find((s) => s.id === sid);
    if (!sighting) throw new StaticApiError("Sighting not found.", 404);
    return serializeDetail(db, sighting) as T;
  }

  if (pathname === "/api/verifier/queue" && method === "GET") {
    requireVerifier(db);
    const filter = (params.get("status") || "all_open").toLowerCase();
    const rows = db.sightings
      .filter((s) => {
        if (filter === "all_open") return s.status === "pending" || s.status === "needs_id";
        if (filter === "reviewed") return s.status === "verified" || s.status === "corrected" || s.status === "rejected";
        if (filter === "all") return true;
        return s.status === filter;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return rows.map((r) => serializeDetail(db, r)) as T;
  }

  const approveMatch = pathname.match(/^\/api\/verifier\/sightings\/(\d+)\/approve$/);
  if (approveMatch && method === "POST") {
    const verifier = requireVerifier(db);
    const s = db.sightings.find((row) => row.id === Number(approveMatch[1]));
    if (!s) throw new StaticApiError("Sighting not found.", 404);
    if (s.is_unknown) throw new StaticApiError("Unknown sightings require ID suggestion or correction first.", 400);
    const body = JSON.parse(String(options.body || "{}")) as { note?: string };
    s.status = "verified";
    s.verified_by = verifier.id;
    s.verified_at = new Date().toISOString();
    if (body.note) s.verifier_note = body.note;
    db.logs.push({
      id: db.nextLogId++,
      sighting_id: s.id,
      actor_id: verifier.id,
      actor_name: verifier.name,
      action: "approved",
      previous_values: null,
      new_values: { status: "verified" },
      note: s.verifier_note,
      created_at: new Date().toISOString(),
    });
    saveDb(db);
    return serializeDetail(db, s) as T;
  }

  const correctMatch = pathname.match(/^\/api\/verifier\/sightings\/(\d+)\/correct$/);
  if (correctMatch && method === "POST") {
    const verifier = requireVerifier(db);
    const s = db.sightings.find((row) => row.id === Number(correctMatch[1]));
    if (!s) throw new StaticApiError("Sighting not found.", 404);
    const body = JSON.parse(String(options.body || "{}")) as {
      common_name: string;
      scientific_name?: string | null;
      category: string;
      note?: string | null;
      mark_sensitive?: boolean;
      mark_species_sensitive?: boolean;
    };
    const sp = findOrCreateSpecies(db, body.common_name, body.scientific_name || null, body.category);
    s.species_id = sp.id;
    s.is_unknown = false;
    s.common_name = sp.common_name;
    s.scientific_name = body.scientific_name || sp.scientific_name;
    s.category = body.category;
    s.status = "corrected";
    s.verified_by = verifier.id;
    s.verified_at = new Date().toISOString();
    s.verifier_note = body.note || null;
    if (body.mark_species_sensitive) {
      sp.is_sensitive = true;
      db.sightings.filter((r) => r.species_id === sp.id).forEach((r) => {
        r.is_sensitive = true;
        syncPublicCoords(db, r);
      });
    } else if (body.mark_sensitive !== undefined) {
      s.is_sensitive = body.mark_sensitive;
      syncPublicCoords(db, s);
    }
    db.logs.push({
      id: db.nextLogId++,
      sighting_id: s.id,
      actor_id: verifier.id,
      actor_name: verifier.name,
      action: "corrected",
      previous_values: null,
      new_values: { common_name: s.common_name },
      note: s.verifier_note,
      created_at: new Date().toISOString(),
    });
    saveDb(db);
    return serializeDetail(db, s) as T;
  }

  const acceptSugMatch = pathname.match(/^\/api\/verifier\/sightings\/(\d+)\/accept-suggestion\/(\d+)$/);
  if (acceptSugMatch && method === "POST") {
    const verifier = requireVerifier(db);
    const sid = Number(acceptSugMatch[1]);
    const sugId = Number(acceptSugMatch[2]);
    const s = db.sightings.find((row) => row.id === sid);
    const chosen = db.suggestions.find((row) => row.id === sugId && row.sighting_id === sid);
    if (!s || !chosen) throw new StaticApiError("Sighting or suggestion not found.", 404);
    const wasUnknown = s.is_unknown;
    const sp = findOrCreateSpecies(
      db,
      chosen.suggested_common_name,
      chosen.suggested_scientific_name,
      chosen.suggested_category
    );
    const nowIso = new Date().toISOString();
    s.species_id = sp.id;
    s.is_unknown = false;
    s.common_name = sp.common_name;
    s.scientific_name = chosen.suggested_scientific_name || sp.scientific_name;
    s.category = chosen.suggested_category;
    s.status = wasUnknown ? "verified" : "corrected";
    s.verified_by = verifier.id;
    s.verified_at = nowIso;
    s.verifier_note = `Accepted community ID suggestion by ${chosen.suggester_name}.`;
    db.suggestions.forEach((sug) => {
      if (sug.sighting_id === sid) {
        if (sug.id === sugId) {
          sug.status = "accepted";
          sug.reviewed_by = verifier.id;
          sug.reviewer_name = verifier.name;
          sug.reviewed_at = nowIso;
        } else if (sug.status === "open") {
          sug.status = "declined";
          sug.reviewed_by = verifier.id;
          sug.reviewer_name = verifier.name;
          sug.reviewed_at = nowIso;
        }
      }
    });
    syncPublicCoords(db, s);
    saveDb(db);
    return serializeDetail(db, s) as T;
  }

  const rejectMatch = pathname.match(/^\/api\/verifier\/sightings\/(\d+)\/reject$/);
  if (rejectMatch && method === "POST") {
    const verifier = requireVerifier(db);
    const s = db.sightings.find((row) => row.id === Number(rejectMatch[1]));
    if (!s) throw new StaticApiError("Sighting not found.", 404);
    const body = JSON.parse(String(options.body || "{}")) as { note: string };
    s.status = "rejected";
    s.verified_by = verifier.id;
    s.verified_at = new Date().toISOString();
    s.verifier_note = body.note;
    saveDb(db);
    return serializeDetail(db, s) as T;
  }

  const sensMatch = pathname.match(/^\/api\/verifier\/sightings\/(\d+)\/sensitivity$/);
  if (sensMatch && method === "POST") {
    const verifier = requireVerifier(db);
    const s = db.sightings.find((row) => row.id === Number(sensMatch[1]));
    if (!s) throw new StaticApiError("Sighting not found.", 404);
    const body = JSON.parse(String(options.body || "{}")) as {
      is_sensitive: boolean;
      note?: string;
    };
    s.is_sensitive = body.is_sensitive;
    syncPublicCoords(db, s);
    db.logs.push({
      id: db.nextLogId++,
      sighting_id: s.id,
      actor_id: verifier.id,
      actor_name: verifier.name,
      action: "sensitivity_changed",
      previous_values: null,
      new_values: { is_sensitive: s.is_sensitive },
      note: body.note || null,
      created_at: new Date().toISOString(),
    });
    saveDb(db);
    return serializeDetail(db, s) as T;
  }

  if (pathname === "/api/species" && method === "GET") {
    const category = params.get("category")?.trim().toLowerCase() || "";
    const search = params.get("search")?.trim().toLowerCase() || "";
    const sensOnly = params.get("sensitive_only") === "true";

    const list = db.species
      .filter((sp) => {
        if (category && sp.category !== category) return false;
        if (sensOnly && !sp.is_sensitive) return false;
        if (search) {
          const hay = `${sp.common_name} ${sp.scientific_name || ""} ${sp.description || ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((sp) => buildSpeciesSummary(db, sp))
      .sort((a, b) => b.sighting_count - a.sighting_count || a.common_name.localeCompare(b.common_name));

    return list as T;
  }

  const spDetailMatch = pathname.match(/^\/api\/species\/([^/]+)$/);
  if (spDetailMatch && method === "GET") {
    const slug = decodeURIComponent(spDetailMatch[1]).toLowerCase();
    const sp = db.species.find((item) => item.slug === slug);
    if (!sp) throw new StaticApiError("Species not found.", 404);
    const summary = buildSpeciesSummary(db, sp);
    const active = db.sightings
      .filter((s) => s.species_id === sp.id && s.status !== "rejected")
      .sort((a, b) => b.observed_at.localeCompare(a.observed_at));
    const months = new Map<string, number>();
    active.forEach((s) => {
      const m = s.observed_at.slice(0, 7);
      months.set(m, (months.get(m) || 0) + 1);
    });
    const detail: SpeciesDetail = {
      ...summary,
      first_observed_at: active.length ? active[active.length - 1].observed_at : null,
      observer_count: new Set(active.map((s) => s.observer_id)).size,
      sightings: active.map((s) => serializeSummary(db, s)),
      monthly_counts: Array.from(months.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, count]) => ({ month, count })),
    };
    return detail as T;
  }

  if (pathname === "/api/dashboard/analytics" && method === "GET") {
    const rows = filterSightings(db, params, true).sort((a, b) =>
      a.observed_at.localeCompare(b.observed_at)
    );
    const monthMap = new Map<
      string,
      { total: number; verified: number; pending: number; needs_id: number; by_category: Record<string, number> }
    >();
    const catMap = new Map<string, number>();
    const spCounts = new Map<number, number>();

    rows.forEach((row) => {
      const m = row.observed_at.slice(0, 7);
      const bucket = monthMap.get(m) || {
        total: 0,
        verified: 0,
        pending: 0,
        needs_id: 0,
        by_category: {},
      };
      bucket.total += 1;
      if (row.status === "verified" || row.status === "corrected") bucket.verified += 1;
      else if (row.status === "needs_id" || row.is_unknown) bucket.needs_id += 1;
      else if (row.status === "pending") bucket.pending += 1;
      bucket.by_category[row.category] = (bucket.by_category[row.category] || 0) + 1;
      monthMap.set(m, bucket);

      catMap.set(row.category, (catMap.get(row.category) || 0) + 1);
      if (row.species_id) spCounts.set(row.species_id, (spCounts.get(row.species_id) || 0) + 1);
    });

    const analytics: DashboardAnalytics = {
      summary: {
        total_sightings: rows.length,
        verified_count: rows.filter((r) => r.status === "verified").length,
        corrected_count: rows.filter((r) => r.status === "corrected").length,
        pending_count: rows.filter((r) => r.status === "pending").length,
        needs_id_count: rows.filter((r) => r.status === "needs_id" || r.is_unknown).length,
        sensitive_sightings_count: rows.filter((r) => serializeSummary(db, r).location_hidden).length,
        distinct_species_count: new Set(rows.map((r) => r.species_id).filter(Boolean)).size,
        observer_count: new Set(rows.map((r) => r.observer_id)).size,
        demo_sightings_count: rows.filter((r) => r.is_demo).length,
      },
      monthly_trends: Array.from(monthMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, d]) => ({ month, ...d })),
      category_breakdown: Array.from(catMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([category, count]) => ({ category, count })),
      top_species: Array.from(spCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([spId, count]) => {
          const sp = db.species.find((item) => item.id === spId)!;
          return {
            slug: sp.slug,
            common_name: sp.common_name,
            scientific_name: sp.scientific_name,
            category: sp.category,
            is_sensitive: sp.is_sensitive,
            is_demo: sp.is_demo,
            count,
          };
        }),
    };
    return analytics as T;
  }

  throw new StaticApiError(`Unsupported demo route: ${method} ${pathname}`, 404);
}
