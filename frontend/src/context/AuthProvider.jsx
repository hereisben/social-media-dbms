import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AuthContext } from "./AuthContext.js";

import {
  login as loginRequest,
  register as registerRequest,
  getCurrentUser,
} from "../api/auth.js";

import {
  ApiError,
  getToken,
  setToken,
  clearToken,
} from "../api/client.js";

import {
  validateSessionProfile,
  isUnauthorizedSession,
} from "../utils/sessionValidation.js";

const SESSION_TIMEOUT_MS = 10000;

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(null);

  const [logoutLocationKey, setLogoutLocationKey] =
    useState(null);

  const operationId = useRef(0);
  const verificationController = useRef(null);

  const cancelVerification = useCallback(() => {
    verificationController.current?.abort();
    verificationController.current = null;
  }, []);

  const invalidateOperations = useCallback(() => {
    operationId.current++;
    cancelVerification();
  }, [cancelVerification]);

  // Clear the current authentication session.
  const logout = useCallback(
    ({ locationKey = null } = {}) => {
      operationId.current++;
      cancelVerification();

      setLogoutLocationKey(locationKey);

      clearToken();
      setUser(null);
      setSessionError(null);
      setLoading(false);
    },
    [cancelVerification],
  );

  // Verify a stored JWT against the backend.
  const verifyStoredSession = useCallback(
    async ({ blocking = true } = {}) => {
      const currentOperation = ++operationId.current;

      cancelVerification();

      if (blocking) {
        setLoading(true);
        setUser(null);
      }

      setSessionError(null);

      const token = getToken();

      if (!token) {
        setUser(null);
        setLoading(false);
        return null;
      }

      const controller = new AbortController();

      verificationController.current = controller;

      let timedOut = false;

      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, SESSION_TIMEOUT_MS);

      function isCurrentOperation() {
        return (
          operationId.current === currentOperation &&
          verificationController.current === controller
        );
      }

      try {
        const data = await getCurrentUser({
          signal: controller.signal,
        });

        if (!isCurrentOperation()) {
          return null;
        }

        if (timedOut) {
          throw new ApiError(
            "Session verification timed out. Please try again.",
          );
        }

        if (getToken() !== token) {
          setUser(null);
          return null;
        }

        const profile = validateSessionProfile(data);

        setUser(profile);
        setSessionError(null);

        return profile;
      } catch (error) {
        if (!isCurrentOperation()) {
          return null;
        }

        if (controller.signal.aborted && !timedOut) {
          return null;
        }

        if (getToken() !== token) {
          setUser(null);
          return null;
        }

        if (isUnauthorizedSession(error)) {
          logout();
          return null;
        }

        const sessionFailure = timedOut
          ? new ApiError(
              "Session verification timed out. Please try again.",
            )
          : error;

        if (blocking) {
          setUser(null);
        }

        setSessionError(
          sessionFailure?.message ||
            "Unable to verify your session. Please try again.",
        );

        throw sessionFailure;
      } finally {
        clearTimeout(timeout);

        if (isCurrentOperation()) {
          verificationController.current = null;
          setLoading(false);
        }
      }
    },
    [cancelVerification, logout],
  );

  // Restore an existing session when the app starts.
  useEffect(() => {
    verifyStoredSession().catch(() => {
      // The verification function stores the error
      // for the session recovery interface.
    });

    return invalidateOperations;
  }, [verifyStoredSession, invalidateOperations]);

  // Retry a failed session restoration.
  const retrySession = useCallback(async () => {
    try {
      return await verifyStoredSession();
    } catch {
      return null;
    }
  }, [verifyStoredSession]);

  // Complete login or registration using a verified profile.
  const authenticate = useCallback(
    async (request, credentials) => {
      const currentOperation = ++operationId.current;

      cancelVerification();

      setLogoutLocationKey(null);
      clearToken();
      setUser(null);
      setSessionError(null);
      setLoading(false);

      try {
        const data = await request(credentials);

        if (operationId.current !== currentOperation) {
          throw new ApiError(
            "Authentication request cancelled.",
          );
        }

        if (typeof data?.token !== "string" || !data.token) {
          throw new ApiError(
            "No authentication token received.",
          );
        }

        setToken(data.token);

        const profileData = await getCurrentUser();

        if (operationId.current !== currentOperation) {
          throw new ApiError(
            "Authentication request cancelled.",
          );
        }

        const profile = validateSessionProfile(profileData);

        setUser(profile);
        setSessionError(null);

        return profile;
      } catch (error) {
        if (operationId.current === currentOperation) {
          clearToken();
          setUser(null);
        }

        throw error;
      }
    },
    [cancelVerification],
  );

  const login = useCallback(
    (credentials) =>
      authenticate(loginRequest, credentials),
    [authenticate],
  );

  const register = useCallback(
    (credentials) =>
      authenticate(registerRequest, credentials),
    [authenticate],
  );

  // Refresh the current user's profile without
  // replacing the authenticated application layout.
  const refreshUser = useCallback(
    () =>
      verifyStoredSession({
        blocking: false,
      }),
    [verifyStoredSession],
  );

  const value = useMemo(
    () => ({
      user,
      loading,
      sessionError,
      logoutLocationKey,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      retrySession,
      refreshUser,
    }),
    [
      user,
      loading,
      sessionError,
      logoutLocationKey,
      login,
      register,
      logout,
      retrySession,
      refreshUser,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
