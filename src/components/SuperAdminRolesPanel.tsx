import { useCallback, useEffect, useState } from 'react';
import { Lock, Save, ShieldCheck } from 'lucide-react';
import type { RbacRoleCode, RbacUserRecord } from '../../shared/types';
import { usePlatform } from '../context/PlatformContext';

interface SuperAdminRolesPanelProps {
  accessToken: string | null;
  currentUserId?: string;
  isSuperAdmin: boolean;
  rolesCatalog: { code: RbacRoleCode; label: string; scope: string }[];
  onRolesUpdated?: () => void;
}

export function SuperAdminRolesPanel({
  accessToken,
  currentUserId,
  isSuperAdmin,
  rolesCatalog,
  onRolesUpdated,
}: SuperAdminRolesPanelProps) {
  const { showToast } = usePlatform();
  const [users, setUsers] = useState<RbacUserRecord[]>([]);
  const [draftRoles, setDraftRoles] = useState<Record<string, RbacRoleCode[]>>({});
  const [loading, setLoading] = useState(false);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const loadRbacUsers = useCallback(async () => {
    if (!isSuperAdmin || !accessToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/admin/rbac/users', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      const loaded = (data.users ?? []) as RbacUserRecord[];
      setUsers(loaded);
      const map: Record<string, RbacRoleCode[]> = {};
      for (const u of loaded) {
        map[u.id] = u.roles;
      }
      setDraftRoles(map);
    } finally {
      setLoading(false);
    }
  }, [accessToken, isSuperAdmin]);

  useEffect(() => {
    void loadRbacUsers();
  }, [loadRbacUsers]);

  function toggleRole(userId: string, roleCode: RbacRoleCode) {
    setDraftRoles((prev) => {
      const current = prev[userId] ?? [];
      const exists = current.includes(roleCode);
      const next = exists ? current.filter((r) => r !== roleCode) : [...current, roleCode];
      return { ...prev, [userId]: next };
    });
  }

  async function saveUserRoles(userId: string) {
    if (!accessToken) return;
    setSavingUserId(userId);
    try {
      const roleCodes = draftRoles[userId] ?? [];
      const res = await fetch(`/api/v1/admin/rbac/users/${userId}/roles`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ roleCodes }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Impossible de mettre à jour ces rôles.');
        return;
      }
      showToast('Attributions de rôles mises à jour.');
      await loadRbacUsers();
      onRolesUpdated?.();
    } finally {
      setSavingUserId(null);
    }
  }

  if (!isSuperAdmin) {
    return (
      <section className="border border-black/10 rounded-lg p-6 bg-[#F4F4F4] flex items-start gap-3">
        <Lock className="w-5 h-5 text-[#E82127] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <h2 className="font-display text-sm font-bold text-[#111111]">
            Attribution des rôles et permissions réservée au Super Administrateur
          </h2>
          <p className="text-[#8A8A8A] leading-relaxed">
            Vous êtes connecté avec un accès administrateur opérationnel. Par gouvernance stricte, seul le compte{' '}
            <span className="font-mono text-[#111111]">super_admin</span> peut attribuer, modifier ou retirer des rôles
            et attributions RBAC aux utilisateurs.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="border-2 border-[#111111] rounded-lg overflow-hidden bg-white">
      <div className="bg-[#F4F4F4] px-6 py-4 border-b border-black/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#E82127] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-bold">
              Attribution exclusive des rôles &amp; permissions (Super Administrateur)
            </h2>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              Seul le Super Admin peut attribuer ou révoquer les rôles RBAC (Admin, Directeur commercial, Analyste, etc.).
            </p>
          </div>
        </div>
        <span className="font-mono text-xs text-[#111111]">
          {loading ? 'Chargement...' : `${users.length} compte(s) enregistré(s)`}
        </span>
      </div>

      <div className="divide-y divide-black/10">
        {users.map((u) => {
          const selected = draftRoles[u.id] ?? u.roles;
          return (
            <div key={u.id} className="p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#111111]">
                    {u.fullName || u.email}{' '}
                    {u.id === currentUserId && (
                      <span className="font-mono text-[11px] text-[#E82127]">(Votre session Super Admin)</span>
                    )}
                  </p>
                  <p className="font-mono text-xs text-[#8A8A8A]">
                    {u.email} · Rôles actuels : {u.roles.length > 0 ? u.roles.join(', ') : 'client standard'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingUserId === u.id}
                  onClick={() => void saveUserRoles(u.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] disabled:opacity-50 self-start whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingUserId === u.id ? 'Enregistrement...' : 'Enregistrer les attributions'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                {rolesCatalog.map((role) => {
                  const checked = selected.includes(role.code);
                  const lockSelf = u.id === currentUserId && role.code === 'super_admin' && checked;
                  return (
                    <label
                      key={role.code}
                      className={`flex items-start gap-2 p-2.5 border rounded-md text-xs cursor-pointer transition-colors ${
                        checked ? 'border-[#111111] bg-[#F4F4F4]' : 'border-black/10 bg-white hover:border-black/30'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={lockSelf}
                        onChange={() => toggleRole(u.id, role.code)}
                        className="mt-0.5 accent-[#111111]"
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold text-[#111111] truncate">{role.label}</span>
                        <span className="block font-mono text-[10px] text-[#8A8A8A]">{role.code}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
