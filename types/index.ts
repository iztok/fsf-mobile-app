export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Worker {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

export interface Location {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
}

export interface Plan {
  id: string;
  planned_date: string;
  start_time: string | null;
  duration_minutes: number;
  notes: string | null;
  status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  location: Location;
  project: Project;
  worker: Worker | null;
  has_report: boolean;
}

export interface Geolocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: string;
}

export interface Report {
  id: string;
  plan_id: string;
  worker_id: string;
  started_at: string;
  completed_at: string;
  actual_duration_minutes: number;
  notes: string | null;
  geolocation: Geolocation | null;
  images: string[];
}

export interface CreateReportData {
  started_at?: string;
  completed_at?: string;
  notes?: string;
  geolocation?: Geolocation;
  time_log_ids?: string[];
}

export interface ImageUploadResponse {
  path: string;
  url: string;
}

export type TimeLogType = 'work' | 'break';

export interface TimeLog {
  id: string;
  plan_id: string;
  report_id?: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  type: TimeLogType;
  synced: boolean;
}

export interface ReportDraft {
  notes: string;
  imageUris: string[];
  geolocation: Geolocation | null;
}

export interface WorkSession {
  planId: string;
  projectName: string;
  locationName: string;
  startedAt: string;
  currentTimeLogId: string | null;
  isPaused: boolean;
  timeLogs: TimeLog[];
  reportDraft: ReportDraft;
}

export interface AuthResponse {
  token: string;
  user: User;
  worker: Worker;
}

export interface ApiError {
  message: string;
  errors?: Record<string, string[]>;
}
