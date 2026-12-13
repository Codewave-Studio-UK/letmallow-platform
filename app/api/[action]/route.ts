// The demo must never resolve an identity, open a database or accept a write.
// Keep the original service under market/ for isolated regression tests only.
export const dynamic = 'force-dynamic';

function unavailable() {
  return Response.json(
    { error: 'This demo runs in your browser.' },
    { status: 404, headers: { 'Cache-Control': 'no-store' } },
  );
}

export { unavailable as GET, unavailable as POST };
