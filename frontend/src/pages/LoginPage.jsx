import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import AuthLayout from "../layouts/AuthLayout.jsx";

import AuthInput from "../components/auth/AuthInput.jsx";
import AuthSubmitButton from "../components/auth/AuthSubmitButton.jsx";
import AuthError from "../components/auth/AuthError.jsx";

import { useAuth } from "../hooks/useAuth.js";

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submittingRef = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setError("");

    const trimmedIdentifier = identifier.trim();

    if (!trimmedIdentifier || !password) {
      setError(
        "Please enter your username or email and password.",
      );

      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      await login({
        identifier: trimmedIdentifier,
        password,
      });
    } catch (error) {
      setError(
        error.message ||
          "Unable to sign in. Please try again.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      description="Sign in to your account"
      footer={
        <p>
          Don't have an account?{" "}
          <Link
            to="/register"
            state={location.state}
          >
            Create account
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
          id="identifier"
          name="identifier"
          label="Username or email"
          icon="user"
          placeholder="Enter your username or email"
          autoComplete="username"
          value={identifier}
          onChange={event =>
            setIdentifier(event.target.value)
          }
          disabled={submitting}
          required
        />

        <AuthInput
          id="password"
          name="password"
          label="Password"
          icon="lock"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          value={password}
          onChange={event =>
            setPassword(event.target.value)
          }
          disabled={submitting}
          required
        />

        <AuthSubmitButton
          submitting={submitting}
          label="Sign In"
          loadingLabel="Signing in..."
        />
      </form>
    </AuthLayout>
  );
}
