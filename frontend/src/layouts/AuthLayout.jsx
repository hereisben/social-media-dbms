import Icon from "../components/ui/Icon.jsx";

import "../styles/auth.css";

export default function AuthLayout({
  title,
  description,
  children,
  footer,
}) {
  return (
    <main className="auth-page">
      <section
        className="auth-card"
        aria-labelledby="auth-heading"
      >
        <header className="auth-header">
          <div className="auth-logo">
            <Icon name="users" size={28} />
          </div>

          <p className="auth-brand">
            Social Media Platform
          </p>

          <h1 id="auth-heading" className="auth-title">
            {title}
          </h1>

          {description && (
            <p className="auth-description">
              {description}
            </p>
          )}
        </header>

        <div className="auth-content">
          {children}
        </div>

        {footer && (
          <footer className="auth-footer">
            {footer}
          </footer>
        )}
      </section>
    </main>
  );
}
