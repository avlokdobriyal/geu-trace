/**
 * Optional "save my ERP login", like a browser's saved passwords, for one or more accounts. The
 * student chooses it after a successful login. Each account is kept only in this phone's secure
 * storage (Android Keystore / iOS Keychain), locked behind fingerprint, face or screen lock where
 * the phone supports it. Never sent to GEU Trace or anywhere else; the CAPTCHA is still typed by
 * the student every time.
 */
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';

/** Removing a saved login always asks first: one stray tap must not delete it. */
export function confirmForget(account: SavedAccount, onRemoved: () => void) {
  Alert.alert(
    'Remove saved login?',
    `${account.name || `ERP ID ${account.userId}`} will be removed from this phone. You can save it again next time you log in.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { await forgetLogin(account.userId); onRemoved(); } },
    ],
  );
}

const LIST = 'geu.erp.logins.v2'; // [{userId, name, locked, savedAt}]: shown without a prompt
const secretKey = (userId: string) => `geu.erp.login.v2.${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;
// Version 1 kept a single account; moved into the list on first read.
const OLD_SECRET = 'geu.erp.login.v1';
const OLD_META = 'geu.erp.login.meta.v1';

export interface SavedAccount {
  userId: string;
  name: string;
  locked: boolean;
  savedAt: string;
  /** Saved by version 1: the secret is still in the old single slot. */
  legacy?: boolean;
}

async function writeList(list: SavedAccount[]) {
  await SecureStore.setItemAsync(LIST, JSON.stringify(list));
}

async function migrate(): Promise<SavedAccount[]> {
  try {
    const raw = await SecureStore.getItemAsync(OLD_META);
    if (!raw) return [];
    const old = JSON.parse(raw) as { userId: string; locked: boolean };
    // The secret itself can't be moved without a fingerprint prompt, so it stays under its old
    // key and is read from there (see readLogin).
    const list = [{ userId: old.userId, name: '', locked: old.locked, savedAt: new Date().toISOString(), legacy: true }];
    await writeList(list);
    await SecureStore.deleteItemAsync(OLD_META);
    return list;
  } catch (e) {
    console.warn(`[saved-login] migration failed: ${e instanceof Error ? e.message : String(e)}`);
    return [];
  }
}

export async function savedAccounts(): Promise<SavedAccount[]> {
  try {
    const raw = await SecureStore.getItemAsync(LIST);
    const list = raw ? (JSON.parse(raw) as SavedAccount[]) : await migrate();
    console.warn(`[saved-login] ${list.length} saved (${raw ? 'list' : 'migrated'})`); // count only
    return list;
  } catch (e) {
    console.warn(`[saved-login] could not read the list: ${e instanceof Error ? e.message : String(e)}`);
    return [];
  }
}

/** Save or update one account; returns whether it is locked behind biometrics / screen lock. */
export async function saveLogin(userId: string, password: string, name = ''): Promise<boolean> {
  const value = JSON.stringify({ userId, password });
  const key = secretKey(userId);
  let locked = false;
  if (SecureStore.canUseBiometricAuthentication()) {
    try {
      await SecureStore.setItemAsync(key, value, {
        requireAuthentication: true,
        authenticationPrompt: 'Confirm to save this ERP login on this phone',
      });
      locked = true;
    } catch {
      locked = false; // prompt cancelled or not enrolled: fall back to the plain keystore below
    }
  }
  if (!locked) await SecureStore.setItemAsync(key, value);
  const before = await savedAccounts();
  // Re-saving the account that lived in the old single slot frees that slot (deleting never prompts).
  if (before.some((a) => a.userId === userId && a.legacy)) await SecureStore.deleteItemAsync(OLD_SECRET).catch(() => undefined);
  const list = before.filter((a) => a.userId !== userId);
  list.unshift({ userId, name, locked, savedAt: new Date().toISOString() });
  await writeList(list);
  return locked;
}

/** Read one account back (shows the fingerprint / screen-lock prompt when locked). Null if cancelled. */
export async function readLogin(account: SavedAccount): Promise<{ userId: string; password: string } | null> {
  const opts = account.locked
    ? { requireAuthentication: true, authenticationPrompt: `Fill in the saved login for ${account.name || account.userId}` }
    : undefined;
  try {
    const raw = await SecureStore.getItemAsync(account.legacy ? OLD_SECRET : secretKey(account.userId), opts);
    const cred = raw ? (JSON.parse(raw) as { userId: string; password: string }) : null;
    return cred && cred.userId === account.userId ? cred : null;
  } catch {
    return null; // prompt cancelled or failed
  }
}

export async function forgetLogin(userId: string): Promise<void> {
  const before = await savedAccounts();
  if (before.some((a) => a.userId === userId && a.legacy)) await SecureStore.deleteItemAsync(OLD_SECRET).catch(() => undefined);
  await SecureStore.deleteItemAsync(secretKey(userId)).catch(() => undefined);
  await writeList(before.filter((a) => a.userId !== userId));
}
