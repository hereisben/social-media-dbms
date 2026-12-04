import { Outlet } from "react-router-dom";

import Header from "../components/layout/Header.jsx";
import Sidebar from "../components/layout/Sidebar.jsx";

import "../styles/main.css";

export default function MainLayout() {
  return (
    <div className="app-shell">
      <Header />

      <div className="app-body">
        <Sidebar />

        <main
          id="main-content"
          className="app-main"
        >
          <div className="app-content">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
