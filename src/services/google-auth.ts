import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import firebaseConfig from '@/firebase-applet-config.json';

/**
 * Escopos mínimos necessários do Google Workspace:
 * - Calendar Events: visualizar e gerenciar compromissos
 * - Meet Space Created: criar salas e links do Google Meet
 * - Gmail Send: enviar convite/link da reunião por e-mail
 */
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'consent' });

// Cache estritamente em memória (nunca persistir access token em localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface GoogleAuthSession {
  user: User;
  accessToken: string;
}

/**
 * Observa o estado de autenticação do Firebase e limpa o token em memória ao sair.
 */
export function initGoogleAuth(
  onAuthSuccess?: (session: GoogleAuthSession) => void,
  onAuthRequired?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.({ user, accessToken: cachedAccessToken });
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthRequired?.();
    }
  });
}

/**
 * Executa o login com conta Google via popup e armazena o token de acesso apenas em memória.
 */
export async function signInWithGoogle(): Promise<GoogleAuthSession> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter a autorização de acesso da conta Google.');
    }

    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

/** Retorna o token de acesso em memória, quando ativo */
export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

/** Limpa o token em memória caso a API retorne 401 (sessão expirada) */
export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

/** Encerra a sessão Google e limpa o token em memória */
export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
