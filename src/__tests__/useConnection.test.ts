/**
 * Unit tests for useConnection hook (TASK-037).
 *
 * Acceptance criteria covered:
 *  1. Connection state tracks connected/disconnected status
 *  2. Credentials are held in memory only (not persisted)
 *  3. Connection success/failure is displayed to user
 *
 * Tests run in jsdom so the full DOM API is available without a real browser.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useConnection, EMPTY_CONFIG } from '../hooks/useConnection';
import {
  setFetchForTesting,
  resetFetchForTesting,
} from '../connection/connectionApi';
import type { ConnectionConfig } from '../types';
import { CONNECTION_PROFILES_STORAGE_KEY } from '../types';

const config: ConnectionConfig = {
  host: 'db.example.com',
  port: 5433,
  database: 'mydb',
  user: 'app_user',
  password: 's3cret',
  schema: 'public',
};

const mockFetch = vi.fn();

function setFetchResponse(response: Response) {
  mockFetch.mockResolvedValue(response as unknown as Response);
}

function setFetchError(error: Error) {
  mockFetch.mockRejectedValue(error);
}

describe('useConnection', () => {
  let originalFetch: typeof fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    mockFetch.mockClear();
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    setFetchForTesting(globalThis.fetch as unknown as typeof fetch);
  });

  afterEach(() => {
    resetFetchForTesting();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('initial state', () => {
    it('starts in disconnected status with no config', () => {
      const { result } = renderHook(() => useConnection());

      expect(result.current.status).toBe('disconnected');
      expect(result.current.isConnected).toBe(false);
      expect(result.current.config).toBeNull();
      expect(result.current.error).toBeNull();
      expect(result.current.message).toBeNull();
    });
  });

  describe('connection state tracks connected/disconnected status (criterion 1)', () => {
    it('transitions to connecting when connect() is called', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.connect(config);
      });

      expect(result.current.status).toBe('connecting');
      expect(result.current.isConnected).toBe(false);

      // Wait for the async operation to complete
      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.status).toBe('connected');
      expect(result.current.isConnected).toBe(true);
    });

    it('transitions to connected on successful connection', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connection established' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(result.current.status).toBe('connected');
      expect(result.current.isConnected).toBe(true);
      expect(result.current.config).toEqual(config);
    });

    it('transitions to error on failed connection', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Invalid credentials' }), {
          status: 401,
          statusText: 'Unauthorized',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(result.current.status).toBe('error');
      expect(result.current.isConnected).toBe(false);
      expect(result.current.error).toBe('Invalid credentials');
      // Credentials remain in memory even on failure
      expect(result.current.config).toEqual(config);
    });

    it('transitions to disconnected on disconnect()', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });
      expect(result.current.status).toBe('connected');

      act(() => {
        result.current.disconnect();
      });

      expect(result.current.status).toBe('disconnected');
      expect(result.current.isConnected).toBe(false);
      expect(result.current.config).toBeNull();
      expect(result.current.error).toBeNull();
      expect(result.current.message).toBeNull();
    });

    it('clears credentials from memory on disconnect', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });
      expect(result.current.config).toEqual(config);

      act(() => {
        result.current.disconnect();
      });

      expect(result.current.config).toBeNull();
    });
  });

  describe('credentials are held in memory only (criterion 2)', () => {
    it('does not persist credentials to localStorage', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      // Verify nothing was written to localStorage
      expect(localStorage.getItem('connection')).toBeNull();
      expect(localStorage.getItem('credentials')).toBeNull();
      expect(localStorage.getItem('password')).toBeNull();
      expect(localStorage.getItem('connectionConfig')).toBeNull();
      expect(localStorage.getItem('dbConfig')).toBeNull();
      expect(localStorage.length).toBe(0);
    });

    it('does not persist credentials to sessionStorage', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(sessionStorage.getItem('connection')).toBeNull();
      expect(sessionStorage.getItem('credentials')).toBeNull();
      expect(sessionStorage.getItem('password')).toBeNull();
      expect(sessionStorage.length).toBe(0);
    });

    it('stores credentials in React state only', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(result.current.config).toEqual(config);
      expect(result.current.config?.password).toBe('s3cret');
    });
  });

  describe('connection success/failure is displayed to user (criterion 3)', () => {
    it('displays success message on successful connection', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connection successful' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(result.current.status).toBe('connected');
      expect(result.current.message).toBe('Connection successful');
      expect(result.current.error).toBeNull();
    });

    it('displays error message on failed connection', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Invalid credentials' }), {
          status: 401,
          statusText: 'Unauthorized',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(result.current.status).toBe('error');
      expect(result.current.error).toBe('Invalid credentials');
      expect(result.current.message).toBeNull();
    });

    it('displays error message on network failure', async () => {
      setFetchError(new TypeError('Failed to fetch'));

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });

      expect(result.current.status).toBe('error');
      expect(result.current.error).toBe('Failed to fetch');
      expect(result.current.message).toBeNull();
    });

    it('clears messages with clearMessage()', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });
      expect(result.current.message).toBe('Connected');

      act(() => {
        result.current.clearMessage();
      });

      expect(result.current.message).toBeNull();
      expect(result.current.error).toBeNull();
      // Status remains connected after clearing message
      expect(result.current.status).toBe('connected');
    });
  });

  describe('credentials are cleared on session end (TASK-048)', () => {
    it('clears credentials when beforeunload fires (page refresh)', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });
      expect(result.current.status).toBe('connected');
      expect(result.current.config).toEqual(config);

      act(() => {
        window.dispatchEvent(new Event('beforeunload'));
      });

      expect(result.current.status).toBe('disconnected');
      expect(result.current.isConnected).toBe(false);
      expect(result.current.config).toBeNull();
      expect(result.current.error).toBeNull();
      expect(result.current.message).toBeNull();
    });

    it('clears credentials when pagehide fires (page close / navigation away)', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });
      expect(result.current.status).toBe('connected');
      expect(result.current.config).toEqual(config);

      act(() => {
        window.dispatchEvent(new Event('pagehide'));
      });

      expect(result.current.status).toBe('disconnected');
      expect(result.current.isConnected).toBe(false);
      expect(result.current.config).toBeNull();
    });

    it('requires a new connection after session end', async () => {
      setFetchResponse(
        new Response(JSON.stringify({ message: 'Connected' }), {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const { result } = renderHook(() => useConnection());

      await act(async () => {
        await result.current.connect(config);
      });
      expect(result.current.isConnected).toBe(true);
      expect(result.current.config).toEqual(config);

      act(() => {
        window.dispatchEvent(new Event('beforeunload'));
      });

      // After session end the connection is gone and credentials are not
      // recoverable: a new connection is required.
      expect(result.current.isConnected).toBe(false);
      expect(result.current.config).toBeNull();
      expect(result.current.status).toBe('disconnected');
    });
  });

  describe('connection profile management (FR-42)', () => {
    const profileConfig: ConnectionConfig = {
      host: 'db.example.com',
      port: 5433,
      database: 'mydb',
      user: 'app_user',
      password: 's3cret',
      schema: 'public',
    };

    beforeEach(() => {
      // Clear localStorage before each test
      localStorage.clear();
    });

    it('starts with no profiles', () => {
      const { result } = renderHook(() => useConnection());
      expect(result.current.profiles).toEqual([]);
    });

    it('saves a profile without the password', () => {
      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.saveProfile(profileConfig, 'production-db');
      });

      expect(result.current.profiles).toHaveLength(1);
      const profile = result.current.profiles[0];
      expect(profile.name).toBe('production-db');
      expect(profile.host).toBe('db.example.com');
      expect(profile.port).toBe(5433);
      expect(profile.database).toBe('mydb');
      expect(profile.user).toBe('app_user');
      expect(profile.schema).toBe('public');
      // Password must NOT be stored in the profile
      expect('password' in profile).toBe(false);
      expect((profile as Record<string, unknown>).password).toBeUndefined();
    });

    it('persists profiles to localStorage', () => {
      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.saveProfile(profileConfig, 'production-db');
      });

      expect(localStorage.getItem(CONNECTION_PROFILES_STORAGE_KEY)).not.toBeNull();
      const stored = JSON.parse(localStorage.getItem(CONNECTION_PROFILES_STORAGE_KEY)!);
      expect(stored).toHaveLength(1);
      expect(stored[0].name).toBe('production-db');
      expect(stored[0].password).toBeUndefined();
    });

    it('loads persisted profiles from localStorage on init', () => {
      const { result: first } = renderHook(() => useConnection());
      act(() => {
        first.current.saveProfile(profileConfig, 'production-db');
      });

      // New hook instance should read from localStorage
      const { result: second } = renderHook(() => useConnection());
      expect(second.current.profiles).toHaveLength(1);
      expect(second.current.profiles[0].name).toBe('production-db');
    });

    it('updates an existing profile when saving with the same name', () => {
      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.saveProfile(profileConfig, 'production-db');
      });
      const firstId = result.current.profiles[0].id;
      const firstCreatedAt = result.current.profiles[0].createdAt;

      const updatedConfig: ConnectionConfig = { ...profileConfig, host: 'newhost.example.com' };
      act(() => {
        result.current.saveProfile(updatedConfig, 'production-db');
      });

      expect(result.current.profiles).toHaveLength(1);
      expect(result.current.profiles[0].id).toBe(firstId);
      expect(result.current.profiles[0].host).toBe('newhost.example.com');
      // createdAt is preserved when updating an existing profile
      expect(result.current.profiles[0].createdAt).toBe(firstCreatedAt);
    });

    it('deletes a profile by id', () => {
      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.saveProfile(profileConfig, 'profile-one');
      });
      act(() => {
        result.current.saveProfile({ ...profileConfig, host: 'other.example.com' }, 'profile-two');
      });
      expect(result.current.profiles).toHaveLength(2);

      const idToDelete = result.current.profiles[0].id;
      act(() => {
        result.current.deleteProfile(idToDelete);
      });

      expect(result.current.profiles).toHaveLength(1);
      expect(result.current.profiles[0].name).toBe('profile-two');
      expect(
        JSON.parse(localStorage.getItem(CONNECTION_PROFILES_STORAGE_KEY)!),
      ).toHaveLength(1);
    });

    it('applyProfile returns config without password', () => {
      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.saveProfile(profileConfig, 'production-db');
      });

      const profileId = result.current.profiles[0].id;
      const applied = result.current.applyProfile(profileId);

      expect(applied).not.toBeNull();
      expect(applied!.host).toBe('db.example.com');
      expect(applied!.port).toBe(5433);
      expect(applied!.database).toBe('mydb');
      expect(applied!.user).toBe('app_user');
      expect(applied!.schema).toBe('public');
      // Password must be empty (never restored from profile)
      expect(applied!.password).toBe('');
    });

    it('applyProfile returns null for unknown id', () => {
      const { result } = renderHook(() => useConnection());
      expect(result.current.applyProfile('nonexistent-id')).toBeNull();
    });

    it('never stores passwords in localStorage', () => {
      const { result } = renderHook(() => useConnection());

      act(() => {
        result.current.saveProfile(profileConfig, 'production-db');
      });

      const stored = JSON.parse(localStorage.getItem(CONNECTION_PROFILES_STORAGE_KEY)!);
      for (const profile of stored) {
        expect(profile.password).toBeUndefined();
        expect(profile).not.toHaveProperty('password');
      }
    });
  });

  describe('EMPTY_CONFIG export', () => {
    it('provides an empty connection config with default port', () => {
      expect(EMPTY_CONFIG).toEqual({
        host: '',
        port: 5432,
        database: '',
        user: '',
        password: '',
        schema: '',
      });
    });
  });
});
