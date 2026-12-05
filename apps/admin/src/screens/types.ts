import type { Catalog } from "@medlib/shared";
import type { Api } from "../lib/api";

export interface ScreenProps {
  api: Api;
  catalog: Catalog;
  /** Loads the catalog again after an edit. */
  reload: () => Promise<void>;
}
