import axios, { AxiosError, AxiosInstance } from 'axios';
import * as SecureStore from 'expo-secure-store';
import * as Device from 'expo-device';
import { AuthResponse, Plan, Report, ApiError, CreateReportData, ImageUploadResponse } from '@/types';
import { config } from '@/config';
const TOKEN_KEY = 'auth_token';

class ApiService {
  private client: AxiosInstance;
  private token: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: config.apiBaseUrl,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });

    this.client.interceptors.request.use((config) => {
      if (this.token) {
        config.headers.Authorization = `Bearer ${this.token}`;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (error.response?.status === 401) {
          this.clearToken();
        }
        return Promise.reject(error);
      }
    );
  }

  async loadToken(): Promise<string | null> {
    try {
      this.token = await SecureStore.getItemAsync(TOKEN_KEY);
      return this.token;
    } catch {
      return null;
    }
  }

  async setToken(token: string): Promise<void> {
    this.token = token;
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  }

  async clearToken(): Promise<void> {
    this.token = null;
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }

  hasToken(): boolean {
    return !!this.token;
  }

  // Auth endpoints
  async login(email: string, password: string): Promise<AuthResponse> {
    const deviceName = Device.deviceName || Device.modelName || 'FSF Mobile App';

    const response = await this.client.post<AuthResponse>('/auth/login', {
      email,
      password,
      device_name: deviceName,
    });
    await this.setToken(response.data.token);
    return response.data;
  }

  async logout(): Promise<void> {
    try {
      await this.client.post('/auth/logout');
    } finally {
      await this.clearToken();
    }
  }

  // Plans endpoints
  async getPlans(): Promise<Plan[]> {
    const response = await this.client.get<{ data: Plan[] }>('/plans');
    return response.data.data;
  }

  async getPlan(id: string): Promise<Plan> {
    const response = await this.client.get<{ data: Plan }>(`/plans/${id}`);
    return response.data.data;
  }

  // Reports endpoints
  async createReport(planId: string, data: CreateReportData): Promise<Report> {
    const response = await this.client.post<{ data: Report }>('/reports', {
      plan_id: planId,
      ...data,
    });
    return response.data.data;
  }

  async getReportForPlan(planId: string): Promise<Report> {
    const response = await this.client.get<{ data: Report }>(
      `/plans/${planId}/report`
    );
    return response.data.data;
  }

  async uploadReportImage(
    reportId: string,
    imageUri: string
  ): Promise<ImageUploadResponse> {
    const formData = new FormData();

    // Get the file extension from the URI
    const uriParts = imageUri.split('.');
    const fileType = uriParts[uriParts.length - 1];

    formData.append('image', {
      uri: imageUri,
      name: `report-image-${Date.now()}.${fileType}`,
      type: `image/${fileType}`,
    } as unknown as Blob);

    const response = await this.client.post<{ data: ImageUploadResponse }>(
      `/reports/${reportId}/images`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return response.data.data;
  }

  async deleteReportImage(reportId: string, path: string): Promise<void> {
    await this.client.delete(`/reports/${reportId}/images`, {
      data: { path },
    });
  }

  // Plan actions
  async startPlanWork(planId: string): Promise<Plan> {
    const response = await this.client.post<{ data: Plan }>(
      `/plans/${planId}/start`
    );
    return response.data.data;
  }

  // Time Log endpoints
  async createTimeLog(data: {
    id?: string;
    plan_id: string;
    started_at: string;
    ended_at?: string | null;
    type?: 'work' | 'break';
  }): Promise<{ id: string }> {
    const response = await this.client.post<{
      data: { id: string };
    }>('/time-logs', data);
    return response.data.data;
  }

  async updateTimeLog(
    id: string,
    data: { ended_at?: string }
  ): Promise<{ id: string }> {
    const response = await this.client.put<{
      data: { id: string };
    }>(`/time-logs/${id}`, data);
    return response.data.data;
  }

  async syncTimeLogs(
    timeLogs: Array<{
      id: string;
      plan_id: string;
      started_at: string;
      ended_at?: string | null;
      type?: 'work' | 'break';
    }>
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    results: Array<{ id: string; status: string }>;
  }> {
    const response = await this.client.post<{
      data: {
        created: number;
        updated: number;
        skipped: number;
        results: Array<{ id: string; status: string }>;
      };
    }>('/time-logs/sync', { time_logs: timeLogs });
    return response.data.data;
  }

  async getTimeLogsForPlan(
    planId: string
  ): Promise<
    Array<{
      id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number | null;
      type: 'work' | 'break';
    }>
  > {
    const response = await this.client.get<{
      data: Array<{
        id: string;
        started_at: string;
        ended_at: string | null;
        duration_seconds: number | null;
        type: 'work' | 'break';
      }>;
    }>(`/plans/${planId}/time-logs`);
    return response.data.data;
  }
}

export const api = new ApiService();
