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
      className={`rounded-lg px-3 py-2 text-sm ${status === "error" ? "bg-rose-100 text-danger" : "bg-mint-100 text-success"}`}
    >
      {message}
    </p>
  );
}
