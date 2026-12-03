import { buildLlmsFull } from "@/lib/llms-full";

export const dynamic = "force-static";
export const runtime = "nodejs";

export function GET() {
  return new Response(buildLlmsFull(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
