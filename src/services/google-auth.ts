import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from '@/src/services/firebase';

/**
 * Escopos mínimos necessários do Google Workspace preservados no provedor:
 * - Calendar Events: visualizar e gerenciar compromissos
 * - Meet Space Created: criar salas e links do Google Meet
 * - Gmail Send: enviar convite/link da reunião por e-mail
 */
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Cache estritamente em memória (nunca persistir access token em localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function notifyTokenChange(token: string | null): void {
  cachedAccessToken = token;
  for (const listener of tokenListeners) {
    listener(token);
  }
}

export interface GoogleAuthSession {
  user: User;
  accessToken: string | null;
}

/** Assina alterações no estado do token de acesso Google Workspace em memória */
export function subscribeGoogleAccessToken(
  listener: (token: string | null) => void
): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

/**
 * Observa o estado de autenticação do Firebase Auth.
 * Garante limpeza imediata do token em memória ao sair da conta.
 */
export function subscribeAuthState(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      notifyTokenChange(null);
    }
    callback(user);
  });
}

/**
 * Executa o login com conta Google via popup.
 * Solicita permissão Workspace e mantém o accessToken estritamente em memória.
 */
export async function signInWithGoogle(forceConsent = false): Promise<GoogleAuthSession> {
  const activeProvider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    activeProvider.addScope(scope);
  }
  activeProvider.setCustomParameters({
    prompt: forceConsent ? 'consent select_account' : 'select_account',
  });

  const result = await signInWithPopup(auth, activeProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  notifyTokenChange(accessToken);

  return {
    user: result.user,
    accessToken,
  };
}

/** Retorna o token de acesso Google Workspace em memória, quando ativo */
export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

/** Limpa o token em memória caso uma API do Workspace retorne 401 */
export function clearGoogleAccessToken(): void {
  notifyTokenChange(null);
}

/** Encerra a sessão no Firebase Auth e limpa o token em memória */
export async function signOutGoogle(): Promise<void> {
  notifyTokenChange(null);
  await auth.signOut();
}
