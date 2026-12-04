import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import AuthLayout from "../layouts/AuthLayout.jsx";

import AuthInput from "../components/auth/AuthInput.jsx";
import AuthTextarea from "../components/auth/AuthTextarea.jsx";
import AuthSubmitButton from "../components/auth/AuthSubmitButton.jsx";
import AuthError from "../components/auth/AuthError.jsx";

import { useAuth } from "../hooks/useAuth.js";

import {
  validateRegistration,
  getRegistrationPayload,
} from "../utils/registerValidation.js";

const initialForm = {
  username: "",
  email: "",
  password: "",
  confirmPassword: "",
  bio: "",
};

export default function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();

  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submittingRef = useRef(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setError("");

    const validationError =
      validateRegistration(form);

    if (validationError) {
      setError(validationError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const payload = getRegistrationPayload(form);

      await register(payload);

    } catch (error) {
      setError(
        error.message ||
          "Unable to create your account. Please try again.",
      );

    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create Account"
      description="Join our community today"
      footer={
        <p>
          Already have an account?{" "}
          <Link
            to="/login"
            state={location.state}
          >
            Sign in
          </Link>
        </p>
      }
    >
      <AuthError message={error} />

      <form
        className="auth-form"
        onSubmit={handleSubmit}
        noValidate
      >
        <AuthInput
          id="username"
          name="username"
          label="Username"
          icon="user"
          placeholder="Choose a username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={form.username}
          onChange={handleChange}
          disabled={submitting}
          maxLength={30}
          required
        />

        <AuthInput
          id="email"
          name="email"
          label="Email"
          icon="mail"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={form.email}
          onChange={handleChange}
          disabled={submitting}
          maxLength={255}
          required
        />

        <div className="auth-field-group">
          <AuthInput
            id="password"
            name="password"
            label="Password"
            icon="lock"
            type="password"
            placeholder="Create a password"
            autoComplete="new-password"
            value={form.password}
            onChange={handleChange}
            disabled={submitting}
            aria-describedby="password-hint"
            required
          />

          <p
            id="password-hint"
            className="auth-hint"
          >
            At least 8 characters, up to 72 UTF-8 bytes.
          </p>
        </div>

        <AuthInput
          id="confirmPassword"
          name="confirmPassword"
          label="Confirm password"
          icon="lock"
          type="password"
          placeholder="Confirm your password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          disabled={submitting}
          required
        />

        <AuthTextarea
          id="bio"
          name="bio"
          label="Bio (optional)"
          placeholder="Tell us a little about yourself"
          value={form.bio}
          onChange={handleChange}
          disabled={submitting}
          maxLength={300}
          rows={3}
        />

        <AuthSubmitButton
          submitting={submitting}
          label="Create Account"
          loadingLabel="Creating account..."
        />
      </form>
    </AuthLayout>
  );
}
