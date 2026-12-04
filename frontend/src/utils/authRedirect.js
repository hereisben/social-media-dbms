const protectedPaths = [
  "/",
  "/search",
  "/friends",
  "/notifications",
  "/reports",
  "/settings",
];

export function getRedirectPath(from) {
  const pathname = from?.pathname;

  if (typeof pathname !== "string") {
    return "/";
  }

  const isAllowed =
    protectedPaths.includes(pathname) ||
    /^\/profile\/[1-9]\d*$/.test(pathname) ||
    /^\/posts\/[1-9]\d*$/.test(pathname);

  if (!isAllowed) {
    return "/";
  }

  const search =
    typeof from.search === "string" &&
    from.search.startsWith("?")
      ? from.search
      : "";

  const hash =
    typeof from.hash === "string" &&
    from.hash.startsWith("#")
      ? from.hash
      : "";

  return `${pathname}${search}${hash}`;
}
