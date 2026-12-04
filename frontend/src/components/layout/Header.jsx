import NotificationCount from "./NotificationCount.jsx";
import { Link } from "react-router-dom";

import Icon from "../ui/Icon.jsx";
import Avatar from "../ui/Avatar.jsx";

import { useAuth } from "../../hooks/useAuth.js";

export default function Header() {
  const { user } = useAuth();

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link
          to="/"
          className="app-brand"
          aria-label="Social Media Platform home"
        >
          <span className="app-brand-logo">
            <Icon name="users" size={24} />
          </span>

          <span className="app-brand-name">
            Social Media Platform
          </span>
        </Link>

        <div className="app-header-actions">
          <Link
            to="/notifications"
            className="app-header-icon"
            aria-label="Notifications"
            title="Notifications"
          >
            <Icon name="bell" size={22} />
            <NotificationCount />
          </Link>

          <Link
            to={`/profile/${user.user_id}`}
            className="app-header-profile"
            aria-label={`My profile: ${user.username}`}
          >
            <Avatar
              username={user.username}
              size={40}
            />

            <span className="app-header-user">
              <span className="app-header-username">
                {user.username}
              </span>

              <span className="app-header-user-label">
                My account
              </span>
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
