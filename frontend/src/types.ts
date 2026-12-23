export type UserRole = "student" | "verifier";

export type Category =
  | "plant"
  | "bird"
  | "mammal"
  | "reptile"
  | "amphibian"
  | "insect"
  | "fungi"
  | "other";

export type SightingStatus =
  | "pending"
  | "needs_id"
  | "verified"
  | "corrected"
  | "rejected";

export const CATEGORY_OPTIONS: { value: Category; label: string }[] = [
  { value: "plant", label: "Plant" },
  { value: "bird", label: "Bird" },
  { value: "insect", label: "Insect" },
  { value: "mammal", label: "Mammal" },
  { value: "reptile", label: "Reptile" },
  { value: "amphibian", label: "Amphibian" },
  { value: "fungi", label: "Fungi" },
  { value: "other", label: "Other" },
];

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_demo: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface DemoAccountInfo {
  label: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  note: string;
}

export interface HealthResponse {
  status: string;
  database: string;
  campus_name: string;
  campus_center_lat: number;
  campus_center_lng: number;
  counts: {
    users: number;
    species: number;
    sightings: number;
  };
}

export interface IdSuggestion {
  id: number;
  sighting_id: number;
  suggested_by: number;
  suggester_name: string;
  suggested_common_name: string;
  suggested_scientific_name: string | null;
  suggested_category: Category | string;
  rationale: string | null;
  status: "open" | "accepted" | "declined";
  reviewed_by: number | null;
  reviewer_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface VerificationLog {
  id: number;
  sighting_id: number;
  actor_id: number | null;
  actor_name: string;
  action: string;
  previous_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  note: string | null;
  created_at: string;
}

export interface SightingSummary {
  id: number;
  observer_id: number;
  observer_name: string;
  species_id: number | null;
  species_slug: string | null;
  is_unknown: boolean;
  common_name: string;
  scientific_name: string | null;
  category: Category | string;
  photo_path: string;
  latitude: number;
  longitude: number;
  location_blur_radius_m: number;
  location_hidden: boolean;
  location_name: string | null;
  observed_at: string;
  notes: string | null;
  status: SightingStatus;
  verifier_note: string | null;
  verified_at: string | null;
  is_demo: boolean;
  suggestion_count: number;
  created_at: string;
}

export interface SightingDetail extends SightingSummary {
  submitted_common_name: string;
  submitted_scientific_name: string | null;
  submitted_category: string;
  verifier_name: string | null;
  suggestions: IdSuggestion[];
  logs: VerificationLog[];
}

export interface SpeciesMonthlyCount {
  month: string;
  count: number;
}

export interface SpeciesSummary {
  id: number;
  slug: string;
  common_name: string;
  scientific_name: string | null;
  category: Category | string;
  conservation_status: string | null;
  is_sensitive: boolean;
  description: string | null;
  habitat_notes: string | null;
  is_demo: boolean;
  sighting_count: number;
  verified_count: number;
  latest_observed_at: string | null;
  cover_photo_path: string | null;
}

export interface SpeciesDetail extends SpeciesSummary {
  first_observed_at: string | null;
  observer_count: number;
  sightings: SightingSummary[];
  monthly_counts: SpeciesMonthlyCount[];
}

export interface DashboardSummary {
  total_sightings: number;
  verified_count: number;
  corrected_count: number;
  pending_count: number;
  needs_id_count: number;
  sensitive_sightings_count: number;
  distinct_species_count: number;
  observer_count: number;
  demo_sightings_count: number;
}

export interface MonthlyTrendPoint {
  month: string;
  total: number;
  verified: number;
  pending: number;
  needs_id: number;
  by_category: Record<string, number>;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface TopSpeciesItem {
  slug: string | null;
  common_name: string;
  scientific_name: string | null;
  category: string;
  is_sensitive: boolean;
  is_demo: boolean;
  count: number;
}

export interface DashboardAnalytics {
  summary: DashboardSummary;
  monthly_trends: MonthlyTrendPoint[];
  category_breakdown: CategoryCount[];
  top_species: TopSpeciesItem[];
}
