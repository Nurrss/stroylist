import Link from "next/link";

// Requests outside a locale land here; the middleware normally adds the locale.
export default function RootNotFound() {
  return (
    <html lang="ru">
      <body style={{ fontFamily: "system-ui", padding: 40 }}>
        <h1>404</h1>
        <Link href="/ru">Stroylist</Link>
      </body>
    </html>
  );
}
