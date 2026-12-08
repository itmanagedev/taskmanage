# Especificação de Segurança Multiusuário + Aprovação Admin (DiaKanban)

## 1. Invariantes de Dados e RBAC
1. **Isolamento Total de Dados Privados**: Nenhum usuário (nem mesmo um administrador) pode ler, criar, editar ou excluir tarefas (`/users/{userId}/tasks`) ou compromissos (`/users/{userId}/appointments`) pertencentes a outro `userId`.
2. **Master Gate de Aprovação**: O acesso às subcoleções `/users/{userId}/tasks` e `/users/{userId}/appointments` exige que `/users/{userId}` exista com `accessStatus == 'approved'` (ou que seja o administrador principal bootstrapped). A revogação do acesso bloqueia imediatamente todas as leituras e escritas.
3. **Administrador Bootstrapped e Registro Confiável (`/admins/{uid}`)**: O e-mail verificado `noc.itmanage@gmail.com` é administrador bootstrapped imutável. Outros usuários só se tornam administradores mediante criação atômica de `/admins/{targetUid}` + atualização de `/users/{targetUid}.role = 'admin'` por um administrador existente.
4. **Prevenção de Autoaprovação e Auto-Escalação**: Novos usuários comuns só podem criar `/users/{uid}` com `role == 'member'` e `accessStatus == 'pending'`. Usuários comuns nunca podem alterar seu próprio `role` ou `accessStatus`.
5. **Atomicidade RBAC (`existsAfter`)**: Promover um usuário para `role: 'admin'` exige `accessStatus == 'approved'` e `existsAfter(/admins/{userId})`. Rebaixar ou revogar acesso exige `!existsAfter(/admins/{userId})`.
6. **Contas Verificadas e Integridade Temporal**: Todas as operações exigem `request.auth.token.email_verified == true`, `createdAt == request.time` na criação, `updatedAt == request.time` nas atualizações e limites `.size()` em todas as strings e arrays.

## 2. "Dirty Dozen" — 12 Payloads Maliciosos que DEVEM Retornar `PERMISSION_DENIED`
1. **Autoaprovação na criação**: Usuário comum cria `/users/userA` com `accessStatus: "approved"` → NEGADO.
2. **Auto-escalação para admin na criação**: Usuário comum cria `/users/userA` com `role: "admin"` → NEGADO.
3. **Auto-escalação na atualização**: Usuário comum tenta atualizar `/users/userA` alterando `role` ou `accessStatus` → NEGADO.
4. **Criação direta em `/admins`**: Usuário comum tenta criar `/admins/userA` → NEGADO (`isAdmin()`).
5. **Bypass do Master Gate pendente**: Usuário com `accessStatus: "pending"` tenta criar ou listar `/users/userA/tasks` → NEGADO (`isApprovedUser`).
6. **Leitura cruzada de tarefas por admin**: Administrador tenta ler `/users/userB/tasks` → NEGADO (`isOwner(userId)`).
7. **Listagem de usuários por membro comum**: Usuário com `role: "member"` tenta `list(/users)` → NEGADO (`isAdmin()`).
8. **Spoofing de e-mail admin não verificado**: Requisição com `email == "noc.itmanage@gmail.com"` e `email_verified: false` → NEGADO (`isVerifiedUser`).
9. **Promoção sem atomicidade**: Admin tenta atualizar `/users/userB` para `role: "admin"` sem criar `/admins/userB` no mesmo batch → NEGADO (`existsAfter`).
10. **Promoção de usuário pendente/recusado**: Admin tenta definir `role: "admin"` com `accessStatus: "pending"` → NEGADO.
11. **Rebaixamento do admin principal**: Outro admin tenta alterar `role` ou `accessStatus` de `noc.itmanage@gmail.com` → NEGADO.
12. **Shadow Field / Resource Poisoning**: Qualquer usuário envia campo extra `superAdmin: true` ou `requestNote` com 1000 caracteres → NEGADO (`keys().hasOnly` e `.size() <= 300`).
