import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/auth/server";

// Better Auth endpoints (session refresh, sign-out from the client, etc.).
export async function GET(request: Request) {
  return toNextJsHandler(auth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(auth()).POST(request);
}
