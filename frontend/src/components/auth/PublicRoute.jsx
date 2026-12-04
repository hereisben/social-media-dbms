import {
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { useAuth } from "../../hooks/useAuth.js";
import { getRedirectPath } from "../../utils/authRedirect.js";

import LoadingScreen from "./LoadingScreen.jsx";
import SessionErrorScreen from "./SessionErrorScreen.jsx";

export default function PublicRoute() {
  const {
    isAuthenticated,
    loading,
    sessionError,
    retrySession,
    logout,
  } = useAuth();

  const location = useLocation();
  const navigate = useNavigate();

  function handleSignInAgain() {
    logout();

    navigate("/login", {
      replace: true,
      state: null,
    });
  }

  if (loading) {
    return (
      <LoadingScreen message="Checking your session..." />
    );
  }

  if (!isAuthenticated && sessionError) {
    return (
      <SessionErrorScreen
        message={sessionError}
        onRetry={retrySession}
        onSignInAgain={handleSignInAgain}
      />
    );
  }

  if (isAuthenticated) {
    return (
      <Navigate
        to={getRedirectPath(location.state?.from)}
        replace
      />
    );
  }

  return <Outlet />;
}
