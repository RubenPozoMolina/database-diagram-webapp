/**
 * useConnection - React hook for PostgreSQL connection state management.
 *
 * Holds connection credentials only in memory for the current session.
 * Credentials are never persisted to localStorage, sessionStorage, or any
 * durable storage. They are cleared when the component unmounts and when
 * the page session ends (page refresh, close, or navigation away).
 *
 * Connection profiles (FR-42) store only non-sensitive connection
 * parameters (host, port, database, user, schema) in localStorage. The
 * password is intentionally excluded and must be re-entered each session
 * (FR-43, FR-44).
 *
 * Connection state tracks connected/disconnected status and exposes
 * success/failure messages for display to the user.
 *
 * Usage:
 *   const { status, config, error, connect, disconnect, isConnected,
 *           profiles, saveProfile, deleteProfile, applyProfile } =
 *     useConnection();
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionConfig, ConnectionProfile, ConnectionResult } from '../types';
import { CONNECTION_PROFILES_STORAGE_KEY } from '../types';
import { submitConnection } from '../connection/connectionApi';

export interface UseConnectionReturn {
  /** Current connection status: 'disconnected' | 'connecting' | 'connected' | 'error' */
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  /** Whether a connection is currently established */
  isConnected: boolean;
  /** The connection config held in memory (password included, never persisted) */
  config: ConnectionConfig | null;
  /** Error message when connection failed, null otherwise */
  error: string | null;
  /** Success message when connection succeeded, null otherwise */
  message: string | null;
  /**
   * Attempts to connect to PostgreSQL with the given config.
   * Credentials are held in memory only for the current session.
   * Returns the connection result (success/failure) so callers can
   * react to the outcome without reading stale closure state.
   */
  connect: (config: ConnectionConfig) => Promise<ConnectionResult>;
  /** Disconnects and clears credentials from memory */
  disconnect: () => void;
  /** Clears any error or success message */
  clearMessage: () => void;
  /** Saved connection profiles (without passwords) */
  profiles: ConnectionProfile[];
  /**
   * Saves the non-password connection parameters as a named profile.
   * The password is intentionally excluded and is never persisted.
   */
  saveProfile: (config: ConnectionConfig, name: string) => void;
  /** Deletes a saved profile by id */
  deleteProfile: (id: string) => void;
  /** Applies a saved profile's non-password fields to a config */
  applyProfile: (id: string) => ConnectionConfig | null;
}

const EMPTY_CONFIG: ConnectionConfig = {
  host: '',
  port: 5432,
  database: '',
  user: '',
  password: '',
  schema: '',
};

function generateProfileId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Reads saved connection profiles from localStorage.
 * Returns an empty array when localStorage is unavailable or empty.
 * Profiles never contain passwords.
 */
function readProfiles(): ConnectionProfile[] {
  try {
    const raw = localStorage.getItem(CONNECTION_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ConnectionProfile[];
  } catch {
    return [];
  }
}

/**
 * Writes connection profiles to localStorage.
 * Never writes passwords.
 */
function writeProfiles(profiles: ConnectionProfile[]): void {
  try {
    localStorage.setItem(
      CONNECTION_PROFILES_STORAGE_KEY,
      JSON.stringify(profiles),
    );
  } catch {
    // localStorage may be unavailable in private browsing; silently ignore.
  }
}

/**
 * Custom hook managing PostgreSQL connection state in memory.
 *
 * Credentials live only in component state (React's in-memory store) and
 * are never written to localStorage, sessionStorage, IndexedDB, cookies,
 * or any other durable browser storage. On unmount, credentials are wiped.
 *
 * Connection profiles (non-password fields only) are persisted to
 * localStorage so users can reuse connection settings across sessions.
 */
export function useConnection(): UseConnectionReturn {
  const [status, setStatus] = useState<
    'disconnected' | 'connecting' | 'connected' | 'error'
  >('disconnected');
  const [config, setConfig] = useState<ConnectionConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ConnectionProfile[]>(() =>
    readProfiles(),
  );

  // Ref to hold the API submit function so we can swap it in tests.
  const apiSubmitRef = useRef<(config: ConnectionConfig) => Promise<ConnectionResult>>(
    submitConnection,
  );

  const connect = useCallback(
    async (connectionConfig: ConnectionConfig): Promise<ConnectionResult> => {
      setStatus('connecting');
      setError(null);
      setMessage(null);

      // Store credentials in memory only (React state, never persisted).
      setConfig(connectionConfig);

      try {
        const result: ConnectionResult = await apiSubmitRef.current(
          connectionConfig,
        );

        if (result.success) {
          setStatus('connected');
          setMessage(result.message ?? 'Connection established');
          setError(null);
          return result;
        } else {
          setStatus('error');
          setError(result.error ?? 'Connection failed');
          setMessage(null);
          // Credentials remain in memory but connection is not established;
          // user can retry without re-entering.
          return result;
        }
      } catch (err) {
        setStatus('error');
        const errorMsg =
          err instanceof Error ? err.message : 'Unexpected connection error';
        setError(errorMsg);
        setMessage(null);
        return { success: false, error: errorMsg };
      }
    },
    [],
  );

  const disconnect = useCallback((): void => {
    setStatus('disconnected');
    setConfig(null);
    setError(null);
    setMessage(null);
  }, []);

  /**
   * Saves the non-password connection parameters as a named profile.
   * The password is intentionally excluded and is never persisted.
   */
  const saveProfile = useCallback(
    (connectionConfig: ConnectionConfig, name: string): void => {
      const existing = profiles.find((p) => p.name === name);
      const profile: ConnectionProfile = {
        id: existing?.id ?? generateProfileId(),
        name,
        host: connectionConfig.host,
        port: connectionConfig.port,
        database: connectionConfig.database,
        user: connectionConfig.user,
        schema: connectionConfig.schema,
        createdAt: existing?.createdAt ?? nowIso(),
        updatedAt: nowIso(),
      };

      const next = existing
        ? profiles.map((p) => (p.id === profile.id ? profile : p))
        : [...profiles, profile];

      setProfiles(next);
      writeProfiles(next);
    },
    [profiles],
  );

  /** Deletes a saved profile by id */
  const deleteProfile = useCallback((id: string): void => {
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    writeProfiles(next);
  }, [profiles]);

  /**
   * Applies a saved profile's non-password fields to a config.
   * Returns null when no profile with the given id exists.
   * The returned config has an empty password (must be re-entered).
   */
  const applyProfile = useCallback(
    (id: string): ConnectionConfig | null => {
      const profile = profiles.find((p) => p.id === id);
      if (!profile) return null;
      return {
        host: profile.host,
        port: profile.port,
        database: profile.database,
        user: profile.user,
        password: '', // password is never restored from a profile
        schema: profile.schema,
      };
    },
    [profiles],
  );

  /**
   * Clears credentials when the page session ends (page refresh, close, or
   * navigation away). `beforeunload` fires on refresh/close/navigation and
   * `pagehide` covers back-forward-cache hide scenarios, so credentials never
   * survive a session end and a new connection is required afterwards.
   * Saved profiles persist in localStorage across sessions.
   */
  useEffect(() => {
    const handleSessionEnd = (): void => {
      disconnect();
    };

    window.addEventListener('beforeunload', handleSessionEnd);
    window.addEventListener('pagehide', handleSessionEnd);

    return () => {
      window.removeEventListener('beforeunload', handleSessionEnd);
      window.removeEventListener('pagehide', handleSessionEnd);
    };
  }, [disconnect]);

  const clearMessage = useCallback((): void => {
    setError(null);
    setMessage(null);
  }, []);

  return {
    status,
    isConnected: status === 'connected',
    config,
    error,
    message,
    connect,
    disconnect,
    clearMessage,
    profiles,
    saveProfile,
    deleteProfile,
    applyProfile,
  };
}

export { EMPTY_CONFIG };
