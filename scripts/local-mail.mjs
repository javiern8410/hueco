// Local mailbox: answers like Resend and keeps the emails in memory, so the
// flows that need an inbox can be tried and tested without sending anything.
//
//   pnpm mail:local     http://127.0.0.1:3026 lists what has been "sent"
//
// and in .env.local: RESEND_API_KEY=local  RESEND_API_URL=http://127.0.0.1:3026
import { createServer } from "node:http";

const port = Number(process.env.LOCAL_MAIL_PORT ?? 3026);
const emails = [];

createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (request.method === "POST" && url.pathname === "/emails") {
    let body = "";
    for await (const chunk of request) body += chunk;
    emails.push(JSON.parse(body));
    if (emails.length > 500) emails.shift();
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ id: crypto.randomUUID() }));
    return;
  }
  const to = url.searchParams.get("to");
  const found = emails.filter((email) => !to || email.to.includes(to));
  if (url.pathname === "/emails") {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(found));
    return;
  }
  response.setHeader("Content-Type", "text/plain; charset=utf-8");
  response.end(
    [...found]
      .reverse()
      .map((e) => `Para: ${e.to}\nAsunto: ${e.subject}\n\n${e.text}`)
      .join(`\n\n${"-".repeat(60)}\n\n`) || "Sin correos todavía.",
  );
}).listen(port, "127.0.0.1", () =>
  console.log(`Local mailbox: http://127.0.0.1:${port}`),
);
