/**
 * Worker entry point. It exports only the default handler: workerd treats every named export of
 * the entry module as an entrypoint and refuses to start on anything else.
 */
import { fetchAccessKeys } from "./access";
import { createHandler } from "./handler";

export default createHandler({
  loadKeys: fetchAccessKeys,
  now: () => Math.floor(Date.now() / 1000),
});
