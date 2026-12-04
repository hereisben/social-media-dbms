import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import { useAuth } from "../../hooks/useAuth.js";

import LoadingScreen from "./LoadingScreen.jsx";
import SessionErrorScreen from "./SessionErrorScreen.jsx";

export default function ProtectedRoute() {
  const {
    isAuthenticated,
    loading,
    sessionError,
    logoutLocationKey,
    retrySession,
    logout,
  } = useAuth();

  const location = useLocation();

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
        onSignInAgain={() =>
          logout({ locationKey: location.key })
        }
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={
          logoutLocationKey === location.key
            ? null
            : { from: location }
        }
        replace
      />
    );
  }

  return <Outlet />;
}
