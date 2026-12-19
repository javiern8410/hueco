export function FormMessage({
  status,
  message,
}: {
  status: "idle" | "ok" | "error";
  message?: string;
}) {
  if (!message) return null;
  return (
    <p
      role={status === "error" ? "alert" : "status"}
      className={`rounded-lg px-3 py-2 text-sm ${status === "error" ? "bg-red-50 text-danger" : "bg-emerald-50 text-success"}`}
    >
      {message}
    </p>
  );
}
