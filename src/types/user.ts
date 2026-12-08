/**
 * Tipos de perfil de usuário, papéis RBAC e controle de aprovação de acesso.
 */

export enum UserRole {
  MEMBER = 'member',
  ADMIN = 'admin',
}

export enum AccessStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export interface UserProfileRecord {
  /** UID do usuário no Firebase Auth */
  uid: string;
  /** Nome de exibição */
  displayName: string;
  /** E-mail verificado da conta Google */
  email: string;
  /** URL da foto de perfil */
  photoURL: string;
  /** Papel RBAC no aplicativo */
  role: UserRole;
  /** Situação da solicitação de acesso */
  accessStatus: AccessStatus;
  /** Observação opcional enviada pelo usuário na solicitação */
  requestNote: string;
  /** Timestamp ISO de criação */
  createdAt: string;
  /** Timestamp ISO da última atualização */
  updatedAt: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'Administrador',
  [UserRole.MEMBER]: 'Membro',
};

export const ACCESS_STATUS_LABELS: Record<AccessStatus, string> = {
  [AccessStatus.PENDING]: 'Pendente',
  [AccessStatus.APPROVED]: 'Aprovado',
  [AccessStatus.REJECTED]: 'Recusado',
};
