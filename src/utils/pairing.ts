import type { AppSettings, SyncProvider } from '../types';

export interface PairingPayload {
  v: 1;
  provider: SyncProvider;
  autoSync?: boolean;
  githubToken?: string;
  gistId?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  googleClientId?: string;
  spreadsheetId?: string;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildPairingPayload(
  provider: SyncProvider,
  settings: Pick<
    AppSettings,
    | 'autoSync'
    | 'githubToken'
    | 'gistId'
    | 'supabaseUrl'
    | 'supabaseAnonKey'
    | 'googleClientId'
    | 'spreadsheetId'
  >
): PairingPayload | null {
  if (provider === 'gist') {
    if (!settings.githubToken.trim()) return null;
    return {
      v: 1,
      provider: 'gist',
      autoSync: settings.autoSync,
      githubToken: settings.githubToken.trim(),
      gistId: settings.gistId.trim() || undefined,
    };
  }

  if (provider === 'supabase') {
    if (!settings.supabaseUrl.trim() || !settings.supabaseAnonKey.trim()) return null;
    return {
      v: 1,
      provider: 'supabase',
      autoSync: settings.autoSync,
      supabaseUrl: settings.supabaseUrl.trim().replace(/\/+$/, ''),
      supabaseAnonKey: settings.supabaseAnonKey.trim(),
    };
  }

  if (!settings.googleClientId.trim()) return null;
  return {
    v: 1,
    provider: 'google',
    autoSync: settings.autoSync,
    googleClientId: settings.googleClientId.trim(),
    spreadsheetId: settings.spreadsheetId.trim() || undefined,
  };
}

export function createPairingLink(baseUrl: string, payload: PairingPayload): string {
  const cleanBase = baseUrl.split('#')[0].split('?')[0];
  const encoded = toBase64Url(JSON.stringify(payload));
  return `${cleanBase}#pair=${encoded}`;
}

export function parsePairingHash(hash: string): PairingPayload | null {
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!trimmed) return null;

  const params = new URLSearchParams(trimmed);
  const raw = params.get('pair');
  if (!raw) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(raw)) as Partial<PairingPayload>;
    if (
      parsed.v !== 1 ||
      (parsed.provider !== 'gist' &&
        parsed.provider !== 'supabase' &&
        parsed.provider !== 'google')
    ) {
      return null;
    }
    return parsed as PairingPayload;
  } catch {
    return null;
  }
}
