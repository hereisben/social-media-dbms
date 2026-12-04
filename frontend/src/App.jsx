import NotificationsPage from "./pages/NotificationsPage.jsx";
import FriendsPage from "./pages/FriendsPage.jsx";
import SearchPage from "./pages/SearchPage.jsx";
import UserProfilePage from "./pages/UserProfilePage.jsx";
import PostDetailsPage from "./pages/PostDetailsPage.jsx";
import MainLayout from "./layouts/MainLayout.jsx";
import { Routes, Route } from "react-router-dom";

import ProtectedRoute from "./components/auth/ProtectedRoute.jsx";
import PublicRoute from "./components/auth/PublicRoute.jsx";

import HomeFeedPage from "./pages/HomeFeedPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

import "./App.css";

export default function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route element={<PublicRoute />}>
        <Route
          path="/login"
          element={<LoginPage />}
        />

        <Route
          path="/register"
          element={<RegisterPage />}
        />
      </Route>

      {/* Protected routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route
            path="/"
            element={<HomeFeedPage />}
          />

          <Route
            path="/profile/:userId"
            element={<UserProfilePage />}
          />

          <Route
            path="/posts/:postId"
            element={<PostDetailsPage />}
          />

          <Route
            path="/search"
            element={<SearchPage />}
          />

          <Route
            path="/friends"
            element={<FriendsPage />}
          />

          <Route
            path="/notifications"
            element={<NotificationsPage />}
          />

          <Route
            path="/reports"
            element={<PlaceholderPage title="Reports" />}
          />

          <Route
            path="/settings"
            element={<PlaceholderPage title="Account Settings" />}
          />
        </Route>
      </Route>

      {/* Unknown routes */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
