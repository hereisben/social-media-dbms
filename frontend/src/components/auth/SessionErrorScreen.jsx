import AuthLayout from "../../layouts/AuthLayout.jsx";

import AuthError from "./AuthError.jsx";
import Icon from "../ui/Icon.jsx";

export default function SessionErrorScreen({
  message,
  onRetry,
  onSignInAgain,
}) {
  return (
    <AuthLayout
      title="Unable to verify session"
      description="We couldn't verify your current session."
    >
      <div className="session-recovery">
        <AuthError
          message={
            message ||
            "Unable to verify your session. Please try again."
          }
        />

        <p className="session-recovery-description">
          Your saved session has been retained.
          Retry when your connection is available.
        </p>

        <button
          type="button"
          className="auth-submit session-retry-button"
          onClick={onRetry}
        >
          Retry Connection
        </button>

        <button
          type="button"
          className="session-signin-button"
          onClick={onSignInAgain}
        >
          <Icon name="logout" size={18} />
          <span>Sign In Again</span>
        </button>
      </div>
    </AuthLayout>
  );
}
