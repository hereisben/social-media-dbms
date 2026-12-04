import { useRef, useState } from "react";

import { useAuth } from "../hooks/useAuth.js";

import {
  updateProfile,
  changePassword,
  deleteAccount,
} from "../api/users.js";

import "../styles/social.css";

export default function SettingsPage() {
  const { user, logout, refreshUser } = useAuth();

  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);

  const guard = useRef(false);

  async function run(section, action, success) {
    if (guard.current) return;

    guard.current = true;
    setBusy(section);
    setMessage(null);

    try {
      await action();

      setMessage({
        section,
        type: "success",
        text: success,
      });
    } catch (err) {
      setMessage({
        section,
        type: "error",
        text: err.message || "Request failed.",
      });
    } finally {
      guard.current = false;
      setBusy(null);
    }
  }

  function feedback(section) {
    if (message?.section !== section) return null;

    return (
      <p
        className={`post-composer-${message.type}`}
        role={message.type === "error" ? "alert" : "status"}
      >
        {message.text}
      </p>
    );
  }

  function saveProfile(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const email = String(data.get("email") || "").trim();
    const bio = String(data.get("bio") || "").trim();

    void run("profile", async () => {
      await updateProfile({
        bio,
        ...(email ? { email } : {}),
      });

      try {
        await refreshUser();
      } catch {
        // Profile changes have already been saved.
      }

      form.elements.email.value = "";
    }, "Profile updated successfully.");
  }

  function savePassword(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const currentPassword = String(data.get("currentPassword"));
    const newPassword = String(data.get("newPassword"));
    const confirmPassword = String(data.get("confirmPassword"));

    if (newPassword !== confirmPassword) {
      setMessage({
        section: "password",
        type: "error",
        text: "New passwords do not match.",
      });

      return;
    }

    void run("password", async () => {
      await changePassword({
        currentPassword,
        newPassword,
      });

      form.reset();
    }, "Password changed successfully.");
  }

  function removeAccount(event) {
    event.preventDefault();

    if (guard.current) return;

    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));

    if (!window.confirm(
      "Permanently delete your account and associated data?"
    )) return;

    void run("delete", async () => {
      await deleteAccount(password);
      logout();
    }, "Account deleted.");
  }

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <h1>Account Settings</h1>
        <p>Manage your profile, password, and account.</p>
      </header>

      <section className="post-card settings-section">
        <h2>Edit Profile</h2>

        <form
          className="settings-form settings-profile-form"
          onSubmit={saveProfile}
        >
          <label>
            Username
            <input value={user.username} disabled />
          </label>

          <label>
            New email (optional)
            <input
              name="email"
              type="email"
              maxLength={254}
              placeholder="Leave blank to keep current email"
              autoComplete="email"
              disabled={Boolean(busy)}
            />
          </label>

          <label>
            Bio
            <textarea
              name="bio"
              defaultValue={user.bio || ""}
              rows={4}
              disabled={Boolean(busy)}
            />
          </label>

          {feedback("profile")}

          <button
            className="post-composer-submit"
            disabled={Boolean(busy)}
          >
            {busy === "profile" ? "Saving..." : "Save profile"}
          </button>
        </form>
      </section>

      <section className="post-card settings-section">
        <h2>Change Password</h2>

        <form
          className="settings-form settings-password-form"
          onSubmit={savePassword}
        >
          <label>
            Current password
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              disabled={Boolean(busy)}
            />
          </label>

          <label>
            New password
            <input
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              disabled={Boolean(busy)}
            />
          </label>

          <label>
            Confirm new password
            <input
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              disabled={Boolean(busy)}
            />
          </label>

          {feedback("password")}

          <button
            className="post-composer-submit"
            disabled={Boolean(busy)}
          >
            {busy === "password" ? "Saving..." : "Change password"}
          </button>
        </form>
      </section>

      <section className="post-card settings-section settings-danger">
        <h2>Delete Account</h2>

        <p>
          Permanently delete your account, posts, comments,
          likes, friendships, and notifications associated
          with your account. This action cannot be undone.
        </p>

        <form
          className="settings-form settings-delete-form"
          onSubmit={removeAccount}
        >
          <label>
            Confirm your password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={Boolean(busy)}
            />
          </label>

          {feedback("delete")}

          <button
            className="post-delete-confirm-button"
            disabled={Boolean(busy)}
          >
            {busy === "delete" ? "Deleting..." : "Delete account"}
          </button>
        </form>
      </section>
    </section>
  );
}
