import Icon from "../ui/Icon.jsx";

export default function AuthError({ message }) {
  if (!message) {
    return null;
  }

  return (
    <div className="auth-error" role="alert">
      <Icon name="alert" size={18} />
      <span>{message}</span>
    </div>
  );
}
