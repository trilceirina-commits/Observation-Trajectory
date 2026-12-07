import { getFramework, type Framework } from "../shared/frameworks.js";

/** The version this server runs, from the FRAMEWORK secret (MA, NC, or NATIONAL). Read on each call so tests can switch it. */
export function serverFramework(): Framework {
  return getFramework(process.env.FRAMEWORK);
}
