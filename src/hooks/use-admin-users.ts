import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
  isBootstrapAdminEmail,
  parseUserProfileDoc,
} from '@/src/services/firebase';
import { AccessStatus, UserProfileRecord, UserRole } from '@/src/types/user';

export interface UseAdminUsersReturn {
  /** Lista de todos os usuários registrados (visível apenas para administradores) */
  users: UserProfileRecord[];
  /** Quantidade de solicitações pendentes aguardando aprovação */
  pendingCount: number;
  /** Carregamento inicial da lista de usuários */
  isLoadingUsers: boolean;
  /** UID do usuário com ação administrativa em andamento */
  busyUserId: string | null;
  /** Mensagem de erro administrativa */
  adminError: string | null;
  /** Feedback breve de ação administrativa concluída */
  adminFeedback: string | null;
  clearAdminError: () => void;
  clearAdminFeedback: () => void;
  /** Aprova a solicitação de acesso de um usuário pendente ou recusado */
  approveUser: (target: UserProfileRecord) => Promise<void>;
  /** Recusa ou revoga o acesso de um usuário (removendo admin atomicamente se aplicável) */
  rejectUser: (target: UserProfileRecord) => Promise<void>;
  /** Promove um usuário aprovado a administrador (batch atômico /users + /admins) */
  promoteToAdmin: (target: UserProfileRecord) => Promise<void>;
  /** Rebaixa um administrador para membro comum (batch atômico /users + /admins) */
  demoteToMember: (target: UserProfileRecord) => Promise<void>;
}

/**
 * Hook exclusivo para administradores gerenciarem solicitações de acesso
 * e concederem ou revogarem permissão de administrador para outros usuários.
 */
export function useAdminUsers(
  currentAdminUid: string | null,
  isAdmin: boolean
): UseAdminUsersReturn {
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!adminFeedback) return;
    const timer = window.setTimeout(() => setAdminFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [adminFeedback]);

  useEffect(() => {
    if (!currentAdminUid || !isAdmin) {
      setUsers([]);
      setIsLoadingUsers(false);
      return;
    }

    setIsLoadingUsers(true);
    setAdminError(null);

    // Consulta estritamente aderente à regra `allow list: if isAdmin() && resource.data.role in ['member', 'admin']`
    const usersQuery = query(
      collection(db, 'users'),
      where('role', 'in', [UserRole.MEMBER, UserRole.ADMIN]),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      usersQuery,
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) =>
          parseUserProfileDoc(docSnap.id, docSnap.data())
        );

        // Ordena: pendentes primeiro, depois aprovados (admins primeiro), depois recusados
        const statusOrder: Record<AccessStatus, number> = {
          [AccessStatus.PENDING]: 0,
          [AccessStatus.APPROVED]: 1,
          [AccessStatus.REJECTED]: 2,
        };

        list.sort((a, b) => {
          const statusDiff = statusOrder[a.accessStatus] - statusOrder[b.accessStatus];
          if (statusDiff !== 0) return statusDiff;
          if (a.role !== b.role) return a.role === UserRole.ADMIN ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        });

        setUsers(list);
        setIsLoadingUsers(false);
      },
      (err) => {
        setIsLoadingUsers(false);
        setAdminError('Não foi possível carregar a lista de solicitações e usuários.');
        try {
          handleFirestoreError(err, OperationType.LIST, 'users');
        } catch {
          // Log estruturado já emitido
        }
      }
    );

    return unsubscribe;
  }, [currentAdminUid, isAdmin]);

  const pendingCount = useMemo(
    () => users.filter((u) => u.accessStatus === AccessStatus.PENDING).length,
    [users]
  );

  const approveUser = useCallback(
    async (target: UserProfileRecord): Promise<void> => {
      if (!currentAdminUid || !isAdmin) return;
      if (target.uid === currentAdminUid || isBootstrapAdminEmail(target.email)) return;

      setBusyUserId(target.uid);
      setAdminError(null);
      const path = `users/${target.uid}`;
      try {
        await updateDoc(doc(db, 'users', target.uid), {
          accessStatus: AccessStatus.APPROVED,
          role: UserRole.MEMBER,
          updatedAt: serverTimestamp(),
        });
        setAdminFeedback(`Acesso liberado para ${target.displayName}.`);
      } catch (err) {
        setAdminError('Não foi possível aprovar o acesso deste usuário.');
        try {
          handleFirestoreError(err, OperationType.UPDATE, path);
        } catch {
          // Log estruturado já emitido
        }
      } finally {
        setBusyUserId(null);
      }
    },
    [currentAdminUid, isAdmin]
  );

  const rejectUser = useCallback(
    async (target: UserProfileRecord): Promise<void> => {
      if (!currentAdminUid || !isAdmin) return;
      if (target.uid === currentAdminUid || isBootstrapAdminEmail(target.email)) return;

      setBusyUserId(target.uid);
      setAdminError(null);
      const path = `users/${target.uid}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', target.uid), {
          accessStatus: AccessStatus.REJECTED,
          role: UserRole.MEMBER,
          updatedAt: serverTimestamp(),
        });
        if (target.role === UserRole.ADMIN) {
          batch.delete(doc(db, 'admins', target.uid));
        }
        await batch.commit();
        setAdminFeedback(`Acesso revogado para ${target.displayName}.`);
      } catch (err) {
        setAdminError('Não foi possível recusar ou revogar o acesso deste usuário.');
        try {
          handleFirestoreError(err, OperationType.WRITE, path);
        } catch {
          // Log estruturado já emitido
        }
      } finally {
        setBusyUserId(null);
      }
    },
    [currentAdminUid, isAdmin]
  );

  const promoteToAdmin = useCallback(
    async (target: UserProfileRecord): Promise<void> => {
      if (!currentAdminUid || !isAdmin) return;
      if (target.uid === currentAdminUid || isBootstrapAdminEmail(target.email)) return;

      setBusyUserId(target.uid);
      setAdminError(null);
      const path = `admins/${target.uid}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', target.uid), {
          accessStatus: AccessStatus.APPROVED,
          role: UserRole.ADMIN,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'admins', target.uid), {
          uid: target.uid,
          grantedBy: currentAdminUid,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        setAdminFeedback(`${target.displayName} agora é administrador.`);
      } catch (err) {
        setAdminError('Não foi possível conceder permissão de administrador.');
        try {
          handleFirestoreError(err, OperationType.WRITE, path);
        } catch {
          // Log estruturado já emitido
        }
      } finally {
        setBusyUserId(null);
      }
    },
    [currentAdminUid, isAdmin]
  );

  const demoteToMember = useCallback(
    async (target: UserProfileRecord): Promise<void> => {
      if (!currentAdminUid || !isAdmin) return;
      if (target.uid === currentAdminUid || isBootstrapAdminEmail(target.email)) return;

      setBusyUserId(target.uid);
      setAdminError(null);
      const path = `admins/${target.uid}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', target.uid), {
          accessStatus: AccessStatus.APPROVED,
          role: UserRole.MEMBER,
          updatedAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'admins', target.uid));
        await batch.commit();
        setAdminFeedback(`${target.displayName} voltou para o perfil de membro.`);
      } catch (err) {
        setAdminError('Não foi possível remover a permissão de administrador.');
        try {
          handleFirestoreError(err, OperationType.DELETE, path);
        } catch {
          // Log estruturado já emitido
        }
      } finally {
        setBusyUserId(null);
      }
    },
    [currentAdminUid, isAdmin]
  );

  return {
    users,
    pendingCount,
    isLoadingUsers,
    busyUserId,
    adminError,
    adminFeedback,
    clearAdminError: () => setAdminError(null),
    clearAdminFeedback: () => setAdminFeedback(null),
    approveUser,
    rejectUser,
    promoteToAdmin,
    demoteToMember,
  };
}
