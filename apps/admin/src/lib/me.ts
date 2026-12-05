import type { Me } from "@medlib/shared";
import { createContext, useContext } from "react";

/** The signed-in user, provided by App once `GET /v1/admin/me` succeeds. */
export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe outside MeContext");
  return me;
}
