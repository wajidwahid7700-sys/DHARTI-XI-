import React, { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api';
import type { AdminOverviewResponse } from './lib/api';
import { AdminDashboardScreen } from './screens/AdminDashboardScreen';
import { CaptainPortalScreen } from './screens/CaptainPortalScreen';
import { LoginScreen } from './screens/LoginScreen';
import { PlayerRosterScreen } from './screens/PlayerRosterScreen';
import { RestrictedPlayersScreen } from './screens/RestrictedPlayersScreen';
import { TeamProfileScreen } from './screens/TeamProfileScreen';
import { TeamRegisterScreen } from './screens/TeamRegisterScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import type { AuthSession, RestrictedPlayer, Team, TournamentSettings } from './types';

type Screen =
  | 'welcome'
  | 'restricted'
  | 'login'
  | 'team_register'
  | 'team_profile'
  | 'team_players'
  | 'captain_portal'
  | 'admin_dashboard';

const DEFAULT_SETTINGS: TournamentSettings = {
  total_fee: 3000,
  advance_fee: 1500,
  remaining_fee: 1500,
  account_title: 'Abdul Wajid',
  bank_wallet: 'JazzCash / Easypaisa',
  account_number: '0300-0000000',
  jazzcash_number: '0300-0000000',
  easypaisa_number: '0345-0000000',
  remaining_due_type: 'after_matches',
  remaining_due_value: '1',
};

export default function App() {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [restrictedPlayers, setRestrictedPlayers] = useState<RestrictedPlayer[]>([]);
  const [loadingRestricted, setLoadingRestricted] = useState(true);
  const [settings, setSettings] = useState<TournamentSettings>(DEFAULT_SETTINGS);
  const [adminOverview, setAdminOverview] = useState<AdminOverviewResponse | null>(null);

  const fetchPublicData = useCallback(async () => {
    try {
      const [rpRes, setRes] = await Promise.all([
        api.getRestrictedPlayers(),
        api.getSettings(),
      ]);
      setRestrictedPlayers(rpRes.players);
      setSettings(setRes);
    } catch {
      // keep existing state on transient network failure
    } finally {
      setLoadingRestricted(false);
    }
  }, []);

  const refreshTeamSession = useCallback(async (token: string) => {
    try {
      const res = await api.getMyTeam(token);
      setSettings(res.settings);
      setSession((prev) => (prev ? { ...prev, team: res.team } : prev));
    } catch {
      // ignore transient refresh failure
    }
  }, []);

  const refreshAdminOverview = useCallback(async (token: string) => {
    try {
      const data = await api.getAdminOverview(token);
      setAdminOverview(data);
      setRestrictedPlayers(data.restricted_players);
      setSettings(data.settings);
    } catch {
      // ignore transient refresh failure
    }
  }, []);

  useEffect(() => {
    fetchPublicData();
  }, [fetchPublicData]);

  // Real-time SSE updates + gentle periodic sync
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'update') {
          fetchPublicData();
          if (session?.role === 'team') {
            refreshTeamSession(session.token);
          } else if (session?.role === 'admin') {
            refreshAdminOverview(session.token);
          }
        }
      } catch {
        // ignore parse errors
      }
    };
    return () => {
      es.close();
    };
  }, [fetchPublicData, refreshAdminOverview, refreshTeamSession, session?.role, session?.token]);

  const routeTeamAfterAuth = (team: Team): Screen => {
    if (team.registration_status === 'Draft' || !team.captain_name || !team.captain_photo_url) {
      return 'team_profile';
    }
    return 'captain_portal';
  };

  const handleAuthenticated = async (auth: AuthSession) => {
    setSession(auth);
    if (auth.role === 'team' && auth.team) {
      setScreen(routeTeamAfterAuth(auth.team));
    } else if (auth.role === 'admin') {
      await refreshAdminOverview(auth.token);
      setScreen('admin_dashboard');
    }
  };

  const handleLogout = () => {
    setSession(null);
    setAdminOverview(null);
    setScreen('login');
  };

  if (screen === 'welcome') {
    return <WelcomeScreen onContinue={() => setScreen('restricted')} />;
  }

  if (screen === 'restricted') {
    return (
      <RestrictedPlayersScreen
        players={restrictedPlayers}
        loading={loadingRestricted}
        onBack={() => setScreen('welcome')}
        onContinue={() => setScreen('login')}
      />
    );
  }

  if (screen === 'login') {
    return (
      <LoginScreen
        onBack={() => setScreen('restricted')}
        onCreateTeam={() => setScreen('team_register')}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (screen === 'team_register') {
    return (
      <TeamRegisterScreen
        onBack={() => setScreen('login')}
        onRegistered={(auth) => {
          setSession(auth);
          setScreen('team_profile');
        }}
      />
    );
  }

  if (screen === 'team_profile' && session?.role === 'team' && session.team) {
    return (
      <TeamProfileScreen
        team={session.team}
        token={session.token}
        onTeamUpdated={(team) => setSession((prev) => (prev ? { ...prev, team } : prev))}
        onNext={() => setScreen('team_players')}
        onLogout={handleLogout}
      />
    );
  }

  if (screen === 'team_players' && session?.role === 'team' && session.team) {
    return (
      <PlayerRosterScreen
        team={session.team}
        token={session.token}
        restrictedPlayers={restrictedPlayers}
        onBack={() => setScreen('team_profile')}
        onTeamUpdated={(team) => setSession((prev) => (prev ? { ...prev, team } : prev))}
        onSubmitted={(team) => {
          setSession((prev) => (prev ? { ...prev, team } : prev));
          setScreen('captain_portal');
        }}
      />
    );
  }

  if (screen === 'captain_portal' && session?.role === 'team' && session.team) {
    return (
      <CaptainPortalScreen
        team={session.team}
        settings={settings}
        token={session.token}
        onTeamUpdated={(team) => setSession((prev) => (prev ? { ...prev, team } : prev))}
        onEditRejected={() => setScreen('team_profile')}
        onLogout={handleLogout}
      />
    );
  }

  if (screen === 'admin_dashboard' && session?.role === 'admin' && session.admin && adminOverview) {
    return (
      <AdminDashboardScreen
        admin={session.admin}
        token={session.token}
        overview={adminOverview}
        onRefresh={() => refreshAdminOverview(session.token)}
        onLogout={handleLogout}
      />
    );
  }

  return <WelcomeScreen onContinue={() => setScreen('restricted')} />;
}
