import { getApp, getApps, initializeApp } from 'firebase/app';
import { User, getAuth } from 'firebase/auth';
import {
  Timestamp,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';
import { AccessStatus, UserProfileRecord, UserRole } from '@/src/types/user';

/** E-mail do administrador principal bootstrapped (sincronizado com firestore.rules) */
export const BOOTSTRAP_ADMIN_EMAIL = 'noc.itmanage@gmail.com';

const MAX_DISPLAY_NAME_LEN = 120;
const MAX_EMAIL_LEN = 160;
const MAX_PHOTO_LEN = 500;
const MAX_REQUEST_NOTE_LEN = 300;

/** Instância única do Firebase App compartilhada entre Auth e Firestore */
export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(firebaseApp);

/** CRITICAL: usa explicitamente o firestoreDatabaseId provisionado para este app */
export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

/** Validação inicial de conectividade com o Firestore */
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique a configuração do Firebase: cliente Firestore offline.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Padroniza e registra erros de permissão/operação no Firestore com contexto de autenticação.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function timestampToISO(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof value === 'string' ? value : new Date().toISOString();
}

/** Converte snapshot bruto do Firestore em UserProfileRecord tipado */
export function parseUserProfileDoc(
  docId: string,
  data: Record<string, unknown>
): UserProfileRecord {
  const email = typeof data.email === 'string' ? data.email : '';
  const isBootstrap = email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const role =
    isBootstrap || data.role === UserRole.ADMIN ? UserRole.ADMIN : UserRole.MEMBER;
  const accessStatus = isBootstrap
    ? AccessStatus.APPROVED
    : data.accessStatus === AccessStatus.APPROVED
    ? AccessStatus.APPROVED
    : data.accessStatus === AccessStatus.REJECTED
    ? AccessStatus.REJECTED
    : AccessStatus.PENDING;

  return {
    uid: typeof data.uid === 'string' ? data.uid : docId,
    displayName:
      typeof data.displayName === 'string' && data.displayName.trim()
        ? data.displayName
        : email.split('@')[0] || 'Usuário',
    email,
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
    role,
    accessStatus,
    requestNote: typeof data.requestNote === 'string' ? data.requestNote : '',
    createdAt: timestampToISO(data.createdAt),
    updatedAt: timestampToISO(data.updatedAt),
  };
}

/** Verifica se o e-mail corresponde ao administrador principal bootstrapped */
export function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL);
}

/**
 * Garante que o documento de perfil `/users/{uid}` exista com o status de aprovação
 * e papel RBAC adequados antes de liberar qualquer subcoleção.
 * - Admin principal (`noc.itmanage@gmail.com`): nasce aprovado com papel `admin` + `/admins/{uid}`.
 * - Novos usuários: nascem como `member` com status `pending` aguardando aprovação de um admin.
 */
export async function ensureUserProfile(user: User): Promise<UserProfileRecord> {
  const uid = user.uid;
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const adminRef = doc(db, 'admins', uid);

  const safeDisplayName = (
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'Usuário'
  ).slice(0, MAX_DISPLAY_NAME_LEN);
  const safeEmail = (user.email?.trim() || 'usuario@local.app').slice(0, MAX_EMAIL_LEN);
  const safePhotoURL = (user.photoURL?.trim() || '').slice(0, MAX_PHOTO_LEN);
  const isBootstrap = Boolean(user.emailVerified && isBootstrapAdminEmail(safeEmail));

  try {
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      if (isBootstrap) {
        const batch = writeBatch(db);
        batch.set(userRef, {
          uid,
          displayName: safeDisplayName,
          email: safeEmail,
          photoURL: safePhotoURL,
          role: UserRole.ADMIN,
          accessStatus: AccessStatus.APPROVED,
          requestNote: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(adminRef, {
          uid,
          grantedBy: uid,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await setDoc(userRef, {
          uid,
          displayName: safeDisplayName,
          email: safeEmail,
          photoURL: safePhotoURL,
          role: UserRole.MEMBER,
          accessStatus: AccessStatus.PENDING,
          requestNote: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const nowISO = new Date().toISOString();
      return {
        uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: isBootstrap ? UserRole.ADMIN : UserRole.MEMBER,
        accessStatus: isBootstrap ? AccessStatus.APPROVED : AccessStatus.PENDING,
        requestNote: '',
        createdAt: nowISO,
        updatedAt: nowISO,
      };
    }

    const existing = snap.data();
    const hasAccessStatus = typeof existing.accessStatus === 'string';

    // Garante upgrade atômico do administrador principal (incluindo contas criadas antes do RBAC)
    if (
      isBootstrap &&
      (existing.role !== UserRole.ADMIN || existing.accessStatus !== AccessStatus.APPROVED)
    ) {
      const adminSnap = await getDoc(adminRef);
      const batch = writeBatch(db);
      batch.update(userRef, {
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: UserRole.ADMIN,
        accessStatus: AccessStatus.APPROVED,
        requestNote:
          typeof existing.requestNote === 'string'
            ? existing.requestNote.slice(0, MAX_REQUEST_NOTE_LEN)
            : '',
        updatedAt: serverTimestamp(),
      });
      if (!adminSnap.exists()) {
        batch.set(adminRef, {
          uid,
          grantedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return parseUserProfileDoc(uid, {
        ...existing,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: UserRole.ADMIN,
        accessStatus: AccessStatus.APPROVED,
      });
    }

    // Migra conta comum legada que ainda não possuía campo accessStatus
    if (!hasAccessStatus) {
      await updateDoc(userRef, {
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: UserRole.MEMBER,
        accessStatus: AccessStatus.PENDING,
        requestNote: '',
        updatedAt: serverTimestamp(),
      });
      return parseUserProfileDoc(uid, {
        ...existing,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: UserRole.MEMBER,
        accessStatus: AccessStatus.PENDING,
        requestNote: '',
      });
    }

    // Sincroniza apenas dados de exibição do Google caso tenham mudado
    const changed =
      existing.displayName !== safeDisplayName ||
      existing.email !== safeEmail ||
      existing.photoURL !== safePhotoURL;
    if (changed) {
      await updateDoc(userRef, {
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        updatedAt: serverTimestamp(),
      });
    }

    return parseUserProfileDoc(uid, {
      ...existing,
      displayName: safeDisplayName,
      email: safeEmail,
      photoURL: safePhotoURL,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Assina em tempo real o documento de perfil do próprio usuário (`/users/{uid}`).
 * Permite liberar ou revogar o acesso instantaneamente quando um administrador decide.
 */
export function subscribeUserProfile(
  uid: string,
  onProfile: (profile: UserProfileRecord | null) => void,
  onError: (message: string) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onProfile(null);
        return;
      }
      onProfile(parseUserProfileDoc(snapshot.id, snapshot.data()));
    },
    (err) => {
      onError('Não foi possível acompanhar o status da sua conta em tempo real.');
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch {
        // Log estruturado já emitido
      }
    }
  );
}

/**
 * Permite que o usuário pendente envie ou atualize uma observação curta para o administrador.
 */
export async function updateOwnRequestNote(uid: string, note: string): Promise<void> {
  const path = `users/${uid}`;
  const safeNote = note.trim().slice(0, MAX_REQUEST_NOTE_LEN);
  try {
    await updateDoc(doc(db, 'users', uid), {
      requestNote: safeNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
