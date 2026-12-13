import { timingSafeEqual } from "node:crypto";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { buildServer } from "@/lib/mcp";
import { optional } from "@/lib/config";
import { USERS, type User } from "@/lib/session";

// Claude connector endpoint (MCP over Streamable HTTP, stateless).
// MCP_TOKENS="sam:<token>,manager:<token>": each token signs Claude in as one portal user.
// No token, no access: the handler below never runs for an unauthenticated request.

function userFor(req: Request): User | null {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!m) return null;
  const given = Buffer.from(m[1]);
  for (const pair of (optional("MCP_TOKENS") ?? "").split(",")) {
    const [id, token] = pair.trim().split(":");
    if (!id || !token || token.length < 24) continue;
    const want = Buffer.from(token);
    if (want.length === given.length && timingSafeEqual(want, given)) return USERS.find((u) => u.id === id) ?? null;
  }
  return null;
}

const handler = createMcpHandler(({ authInfo }) => {
  const user = USERS.find((u) => u.id === authInfo?.clientId);
  if (!user) throw new Error("unauthenticated");
  return buildServer(user, optional("MCP_LEVEL") === "read" ? "read" : "propose");
}, { responseMode: "json" });

async function serve(req: Request) {
  const user = userFor(req);
  if (!user) return Response.json({ error: "Unauthorized: send Authorization: Bearer <your MCP token>." }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  return handler.fetch(req, { authInfo: { token: "redacted", clientId: user.id, scopes: [] } });
}

export const POST = serve;
export const GET = serve;
export const DELETE = serve;
