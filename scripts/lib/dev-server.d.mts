export function devServer(extra: string[]): {
  args: string[];
  env: { SERVER_REACH: "this-computer" | "network" };
  note?: string;
};
