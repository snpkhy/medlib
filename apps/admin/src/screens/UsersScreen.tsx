import { type AdminUser, canManageUsers, ROLES, type Role } from "@medlib/shared";
import { useState } from "react";
import { Back, ErrorBox, Field, Loading, PageHead, Section, useSubmit } from "../components";
import type { Api } from "../lib/api";
import { emptyUserForm, userBody } from "../lib/forms";
import { useMe } from "../lib/me";
import { initialOf } from "../lib/stats";
import { t } from "../lib/texts";
import { useAsync } from "../lib/useAsync";

function RoleSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: Role;
  onChange: (role: Role) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as Role)}
    >
      {ROLES.map((role) => (
        <option key={role} value={role}>
          {t.roleNames[role]}
        </option>
      ))}
    </select>
  );
}

export function UsersScreen({ api }: { api: Api }) {
  const me = useMe();
  const list = useAsync("users", () => api.users());
  const { status, run, fail } = useSubmit();
  const [form, setForm] = useState(emptyUserForm);

  if (!canManageUsers(me.role)) {
    return (
      <>
        <Back to={{ name: "home" }} />
        <p className="muted">{t.forbidden}</p>
      </>
    );
  }

  const users = list.data?.users ?? [];
  const owner = list.data?.owner ?? null;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const taken = [...users.map((u) => u.email), ...(owner ? [owner] : [])];
    const parsed = userBody(form, taken);
    if (!parsed.ok) return fail(new Error(parsed.error));
    if (await run(() => api.saveUser(parsed.value.email, parsed.value.role))) {
      setForm(emptyUserForm());
      list.reload();
    }
  }

  async function change(user: AdminUser, role: Role) {
    if (await run(() => api.saveUser(user.email, role))) list.reload();
  }

  async function remove(user: AdminUser) {
    if (!window.confirm(t.confirmDeleteUser(user.email))) return;
    if (await run(() => api.removeUser(user.email))) list.reload();
  }

  return (
    <>
      <PageHead title={t.users} sub={t.usersIntro} />
      <Section title={t.whoHasAccess}>
        <p className="muted">{t.roleHelp}</p>
        {status.kind === "error" && <ErrorBox error={status.error} />}
        {list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <Loading />
        ) : (
          <div>
            {owner && (
              <div className="users-row">
                <span className="avatar" aria-hidden="true">
                  {initialOf(owner)}
                </span>
                <span className="who">
                  {owner} <span className="badge">{t.owner}</span>
                  {owner === me.email && <small className="muted"> · {t.you}</small>}
                </span>
                <small className="muted owner-note">{t.ownerNote}</small>
              </div>
            )}
            {users.map((user) => {
              const self = user.email === me.email;
              return (
                <div key={user.email} className="users-row">
                  <span className="avatar" aria-hidden="true">
                    {initialOf(user.email)}
                  </span>
                  <span className="who">
                    {user.email}
                    {self && <small className="muted"> · {t.you}</small>}
                    <br />
                    <small className="muted">{t.addedBy(user.addedBy)}</small>
                  </span>
                  <RoleSelect
                    value={user.role}
                    label={`${t.role}: ${user.email}`}
                    disabled={self || status.kind === "busy"}
                    onChange={(role) => void change(user, role)}
                  />
                  {!self && (
                    <button
                      type="button"
                      className="danger small"
                      disabled={status.kind === "busy"}
                      onClick={() => void remove(user)}
                    >
                      {t.delete}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <form className="card" onSubmit={add}>
        <h2>{t.addUser}</h2>
        <div className="add-user">
          <Field
            label={t.email}
            value={form.email}
            required
            onChange={(email) => setForm({ ...form, email })}
          />
          <RoleSelect
            value={form.role}
            label={t.role}
            onChange={(role) => setForm({ ...form, role })}
          />
          <button type="submit" disabled={status.kind === "busy"}>
            {t.add}
          </button>
        </div>
      </form>
    </>
  );
}
