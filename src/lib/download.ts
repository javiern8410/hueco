/** A file only the person asking gets: never cached. */
export const download = (body: string, filename: string, type = "text/plain") =>
  new Response(body, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
