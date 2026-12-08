/**
 * Where the back arrow of a Lab screen goes. The Lab tab is a menu of three sections; a model or
 * a calculator goes back to its section's list, and a section goes back to the menu.
 */
export function labParent(route: string): string | null {
  if (!route.startsWith("/lab/")) return null;
  const [section, item] = route.slice("/lab/".length).split("/");
  if (item !== undefined && item !== "") {
    if (section === "atlas" || section === "calc" || section === "ext") return `/lab/${section}`;
  }
  if (section === "ext") return "/lab/atlas";
  return "/lab";
}
