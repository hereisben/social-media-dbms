import Icon from "./Icon.jsx";

export default function Avatar({
  username = "",
  size = 40,
  className = "",
}) {
  const initial = Array.from(
    username.trim(),
  )[0]?.toUpperCase();

  return (
    <span
      className={`user-avatar ${className}`.trim()}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
      }}
      aria-hidden="true"
    >
      {initial || (
        <Icon
          name="user"
          size={Math.round(size * 0.55)}
        />
      )}
    </span>
  );
}
