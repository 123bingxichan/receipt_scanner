/**
 * How to start the development server. SERVER_REACH=this-computer tells the app that it can't be reached
 * from the network, without which it refuses LOCAL_NO_SIGN_IN (see localUserAllowed in lib/auth/config.ts).
 * @param {string[]} extra options typed after "npm run dev --"
 * @returns {{ args: string[], env: { SERVER_REACH: "this-computer" | "network" }, note?: string }}
 */
export function devServer(extra) {
  // Next.js takes -H x, -Hx, --hostname x, --hostname=x, and shortened forms of the long one.
  const choosesHost = extra.some((arg) => /^(-H|--h(o(s(t.*)?)?)?(=|$))/.test(arg));
  if (choosesHost) {
    return {
      args: ["dev", "--turbopack", ...extra],
      env: { SERVER_REACH: "network" },
      note: "\nOther devices may be able to reach this server, so everyone has to sign in, even on this computer.\n"
    };
  }
  return { args: ["dev", "--turbopack", "-H", "localhost", ...extra], env: { SERVER_REACH: "this-computer" } };
}
