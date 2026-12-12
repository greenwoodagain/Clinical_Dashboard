// Simple shared-password protection for the dashboard, since it displays
// real student names, hours, and compliance flags. The password itself is
// never committed to the repo — it's read from the DASHBOARD_PASSWORD
// environment variable configured in the Vercel project settings.
export const config = {
  matcher: "/((?!favicon.ico).*)",
};

export default function middleware(request) {
  const authHeader = request.headers.get("authorization");

  if (authHeader) {
    const [scheme, encoded] = authHeader.split(" ");
    if (scheme === "Basic" && encoded) {
      const decoded = atob(encoded);
      const password = decoded.slice(decoded.indexOf(":") + 1);
      if (password === process.env.DASHBOARD_PASSWORD) {
        return;
      }
    }
  }

  return new Response("Authentication required", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Clinical Dashboard"',
    },
  });
}
