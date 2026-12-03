import type {
  AdminAccount,
  AuditLog,
  Player,
  RestrictedPlayer,
  Team,
  TournamentSettings,
} from '../types';

export interface AdminOverviewResponse {
  stats: {
    total_teams: number;
    pending_teams: number;
    approved_teams: number;
    finalized_teams: number;
    rejected_teams: number;
    total_players: number;
    total_advance_collected: number;
    total_remaining_due: number;
  };
  teams: Team[];
  restricted_players: RestrictedPlayer[];
  settings: TournamentSettings;
  admins: AdminAccount[];
  audit_logs: AuditLog[];
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

/**
 * Compresses and resizes a selected File or dataUrl image client-side so
 * mobile camera photos upload quickly and stay well within server size caps.
 */
export function compressImageToDataUrl(fileOrDataUrl: File | string, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const loadSrc = (src: string) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Could not process selected image.'));
      img.src = src;
    };

    if (typeof fileOrDataUrl === 'string') {
      loadSrc(fileOrDataUrl);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadSrc(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(fileOrDataUrl);
  });
}

export async function uploadImage(dataUrl: string, token: string): Promise<string> {
  const res = await request<{ url: string }>(
    '/api/uploads',
    {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    },
    token
  );
  return res.url;
}

export const api = {
  getSettings: () => request<TournamentSettings>('/api/settings'),
  getRestrictedPlayers: () => request<{ players: RestrictedPlayer[] }>('/api/restricted-players'),

  registerTeam: (payload: { team_name: string; password: string; confirm_password: string }) =>
    request<{ role: 'team'; token: string; team: Team }>('/api/auth/team/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginTeam: (payload: { team_id: string; password: string }) =>
    request<{ role: 'team'; token: string; team: Team }>('/api/auth/team/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginAdmin: (payload: { admin_id: string; password: string }) =>
    request<{ role: 'admin'; token: string; admin: AdminAccount }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyTeam: (token: string) =>
    request<{ team: Team; settings: TournamentSettings }>('/api/teams/me', {}, token),

  updateMyProfile: (
    token: string,
    payload: {
      team_name: string;
      logo_url: string;
      captain_name: string;
      captain_mobile: string;
      captain_photo_url: string;
      vice_captain_name: string;
    }
  ) =>
    request<{ team: Team }>(
      '/api/teams/me/profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  updateMyPlayers: (token: string, players: Player[]) =>
    request<{ team: Team }>(
      '/api/teams/me/players',
      {
        method: 'PUT',
        body: JSON.stringify({ players }),
      },
      token
    ),

  submitMyTeam: (token: string) =>
    request<{ team: Team }>(
      '/api/teams/me/submit',
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
      token
    ),

  submitMyPayment: (
    token: string,
    payload: { payment_method: 'JazzCash' | 'Easypaisa'; payment_receipt_url: string; payment_tx_ref?: string }
  ) =>
    request<{ team: Team }>(
      '/api/teams/me/payment',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  // Admin endpoints
  getAdminOverview: (token: string) => request<AdminOverviewResponse>('/api/admin/overview', {}, token),

  adminTeamDecision: (
    token: string,
    teamId: number,
    action: 'approve' | 'reject' | 'finalize',
    note = ''
  ) =>
    request<{ team: Team }>(
      `/api/admin/teams/${teamId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ action, note }),
      },
      token
    ),

  adminToggleLock: (token: string, teamId: number, locked: boolean, reason = '') =>
    request<{ team: Team }>(
      `/api/admin/teams/${teamId}/lock`,
      {
        method: 'POST',
        body: JSON.stringify({ locked, reason }),
      },
      token
    ),

  adminUpdatePlayers: (token: string, teamId: number, players: Player[], reason: string) =>
    request<{ team: Team }>(
      `/api/admin/teams/${teamId}/players`,
      {
        method: 'PUT',
        body: JSON.stringify({ players, reason }),
      },
      token
    ),

  adminPaymentDecision: (
    token: string,
    teamId: number,
    payload: {
      action:
        | 'approve'
        | 'approve_and_finalize'
        | 'reject'
        | 'mark_remaining_paid'
        | 'unmark_remaining_paid';
      note?: string;
      advance_paid_amount?: number;
    }
  ) =>
    request<{ team: Team }>(
      `/api/admin/teams/${teamId}/payment`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminCreateTeam: (
    token: string,
    payload: {
      team_name: string;
      captain_name: string;
      captain_mobile?: string;
      vice_captain_name: string;
      password: string;
    }
  ) =>
    request<{ team: Team }>(
      '/api/admin/teams',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminEditTeamProfile: (
    token: string,
    teamId: number,
    payload: {
      team_name: string;
      captain_name: string;
      captain_mobile: string;
      vice_captain_name: string;
    }
  ) =>
    request<{ team: Team }>(
      `/api/admin/teams/${teamId}/profile`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminResetTeamPassword: (token: string, teamId: number, password: string) =>
    request<{ ok: boolean }>(
      `/api/admin/teams/${teamId}/password`,
      {
        method: 'PUT',
        body: JSON.stringify({ password }),
      },
      token
    ),

  adminDeleteTeam: (token: string, teamId: number) =>
    request<{ ok: boolean }>(`/api/admin/teams/${teamId}`, { method: 'DELETE' }, token),

  adminAddRestrictedPlayer: (token: string, payload: { full_name: string; reason?: string }) =>
    request<{ player: RestrictedPlayer }>(
      '/api/admin/restricted-players',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminUpdateRestrictedPlayer: (token: string, id: number, payload: { full_name: string; reason?: string }) =>
    request<{ ok: boolean }>(
      `/api/admin/restricted-players/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminDeleteRestrictedPlayer: (token: string, id: number) =>
    request<{ ok: boolean }>(`/api/admin/restricted-players/${id}`, { method: 'DELETE' }, token),

  adminUpdateSettings: (token: string, payload: TournamentSettings) =>
    request<{ settings: TournamentSettings }>(
      '/api/admin/settings',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminCreateAdmin: (
    token: string,
    payload: { admin_code: string; full_name: string; password: string; role: 'Super Admin' | 'Admin' }
  ) =>
    request<{ admin: AdminAccount }>(
      '/api/admin/admins',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  adminResetAdminPassword: (token: string, id: number, password: string) =>
    request<{ ok: boolean }>(
      `/api/admin/admins/${id}/password`,
      {
        method: 'PUT',
        body: JSON.stringify({ password }),
      },
      token
    ),

  adminDeleteAdmin: (token: string, id: number) =>
    request<{ ok: boolean }>(`/api/admin/admins/${id}`, { method: 'DELETE' }, token),
};
