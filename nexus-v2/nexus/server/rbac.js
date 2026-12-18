'use strict';
// RBAC: cada função recebe somente as permissões necessárias. Negação por padrão.
const ROLES = ['superadmin', 'admin', 'corretor', 'fiscal', 'candidato'];
const RANK = { superadmin: 5, admin: 4, corretor: 3, fiscal: 2, candidato: 1 };
const P = {
  candidato: ['exam:take', 'own:results'],
  fiscal: ['proctor:monitor', 'proctor:terminate', 'attempts:list:basic'],
  corretor: ['attempts:list', 'attempts:read', 'bank:read', 'bank:read:key'],
  admin: ['config:read', 'config:write', 'bank:read', 'bank:read:key', 'bank:import', 'bank:export', 'bank:toggle',
    'attempts:list', 'attempts:read', 'attempts:release', 'attempts:invalidate', 'attempts:delete', 'attempts:export',
    'proctor:monitor', 'proctor:terminate', 'users:read', 'users:manage', 'audit:read', 'sessions:revoke'],
  superadmin: ['*'],
};
// funções de candidato (exam:*, own:*) jamais são herdadas pelo curinga do superadmin
const can = (role, perm) => !!P[role] && (P[role].includes(perm) || (P[role].includes('*') && !/^(exam|own):/.test(perm)));
const permsOf = role => (P[role] && P[role].includes('*')) ? ['*'] : (P[role] || []).slice();
const isStaff = role => role !== 'candidato';
// quem pode criar/gerenciar quem: somente funções estritamente inferiores; superadmin gerencia admins.
const canManage = (actor, targetRole) => actor === 'superadmin' ? ROLES.includes(targetRole) : (actor === 'admin' && ['corretor', 'fiscal', 'candidato'].includes(targetRole));
module.exports = { ROLES, RANK, can, permsOf, isStaff, canManage };
