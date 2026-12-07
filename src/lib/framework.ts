import { getFramework, type Framework } from "../../shared/frameworks";

// The server says which version this is (MA, NC, or NATIONAL). It's set once,
// before the workspace loads, so storage and screens all read the same one.
let active: Framework = getFramework("MA");

export function setFramework(id: string | undefined): void {
  active = getFramework(id);
  document.title = active.appName;
}

export function fw(): Framework {
  return active;
}
