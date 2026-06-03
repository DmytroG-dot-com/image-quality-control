export const runtime = "nodejs";
export const maxDuration = 300;

const WEBHOOK_URL =
  process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL ??
  "";

export async function POST(request: Request) {
  try {
    if (!WEBHOOK_URL) {
      return new Response(
        "Set NEXT_PUBLIC_N8N_WEBHOOK_URL to your n8n webhook URL before sending files.",
        { status: 500 }
      );
    }

    const formData = await request.formData();

    const forwardForm = new FormData();
    for (const [key, value] of formData.entries()) {
      if (value instanceof File) {
        forwardForm.append(key, value, value.name);
      } else {
        forwardForm.append(key, value);
      }
    }

    const response = await fetch(WEBHOOK_URL, {
      method: "POST",
      body: forwardForm
    });

    const contentType = response.headers.get("content-type") || "text/plain";
    const body = await response.text();

    return new Response(body, {
      status: response.status,
      headers: {
        "content-type": contentType
      }
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reach workflow";
    return new Response(message, { status: 500 });
  }
}
