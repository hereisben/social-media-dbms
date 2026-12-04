import { NavLink, useLocation } from "react-router-dom";

import Icon from "../ui/Icon.jsx";
import Avatar from "../ui/Avatar.jsx";

import { useAuth } from "../../hooks/useAuth.js";

export default function Sidebar() {
  const { user, logout } = useAuth();
  const location = useLocation();

  const navigationItems = [
    {
      label: "Home Feed",
      path: "/",
      icon: "home",
    },
    {
      label: "Search",
      path: "/search",
      icon: "search",
    },
    {
      label: "My Profile",
      path: `/profile/${user.user_id}`,
      icon: "user",
    },
    {
      label: "Friends",
      path: "/friends",
      icon: "users",
    },
    {
      label: "Notifications",
      path: "/notifications",
      icon: "bell",
    },
    {
      label: "Reports",
      path: "/reports",
      icon: "reports",
    },
    {
      label: "Settings",
      path: "/settings",
      icon: "settings",
    },
  ];

  function handleLogout() {
    logout({ locationKey: location.key });
  }

  return (
    <aside className="app-sidebar">
      <div className="app-sidebar-inner">
        <p className="app-sidebar-label">
          Workspace
        </p>

        <nav
          className="app-navigation"
          aria-label="Main navigation"
        >
          {navigationItems.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              end
              className={({ isActive }) =>
                `app-nav-link${isActive ? " is-active" : ""}`
              }
            >
              <Icon
                name={item.icon}
                size={20}
              />

              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="app-sidebar-footer">
          <div className="app-sidebar-account">
            <Avatar
              username={user.username}
              size={36}
            />

            <div className="app-sidebar-account-info">
              <span className="app-sidebar-username">
                {user.username}
              </span>

              <span className="app-sidebar-account-label">
                My account
              </span>
            </div>
          </div>

          <button
            type="button"
            className="app-logout-button"
            onClick={handleLogout}
          >
            <Icon name="logout" size={20} />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
