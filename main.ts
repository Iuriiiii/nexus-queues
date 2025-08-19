const PORT = Number(Deno.env.get("PORT")) || 8802;
const ACCESS_TOKEN = Deno.env.get("ACCESS_TOKEN");

if (!ACCESS_TOKEN) {
  throw new Error("Missing ACCESS_TOKEN environment variable");
}

export interface INotification {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
  /**
   * ISO 8601 format.
   */
  time: string;
}

function isPast(time: Date) {
  const now = new Date();
  const diff = time.getTime() - now.getTime();
  return diff <= 0;
}

function isNotification(x: unknown): x is INotification {
  return !!x && typeof x === "object" && "url" in x && "time" in x;
}

export function createHandler(kv: Deno.Kv) {
  kv.listenQueue(async (msg: unknown) => {
    if (isNotification(msg)) {
      const request = await fetch(msg.url, {
        method: msg.method,
        headers: msg.headers,
        body: msg.body,
      });

      if (!request.ok) {
        console.error(`Failed to send notification to ${msg.url}:`, request);
      }

      await request.text();
      console.info("Message processed:\n", JSON.stringify(msg, null, 2));
    }
  });

  return async function handler(req: Request): Promise<Response> {
    if (req.headers.get("Authorization") !== ACCESS_TOKEN) {
      return new Response("Unauthorized", { status: 401 });
    }

    const url = new URL(req.url);

    if (req.method === "POST" && url.pathname === "/notify") {
      try {
        const notification: INotification = await req.json();

        // Validate the notification structure (basic check)
        if (!notification.url || !notification.time) {
          return new Response("Invalid notification format", { status: 400 });
        }

        const time = new Date(notification.time);

        await kv.enqueue(
          notification,
          isPast(time) ? void 0 : ({ delay: time.getTime() - Date.now() }),
        );

        console.log(`Notification queued: ${JSON.stringify(notification)}`);
        return new Response("Notification received and queued", {
          status: 200,
        });
      } catch (error: unknown) {
        let errorMessage = "An unknown error occurred";
        if (error instanceof Error) {
          errorMessage = error.message;
        }
        console.error("Error processing notification:", error);
        return new Response(`Error: ${errorMessage}`, { status: 500 });
      }
    } else {
      return new Response("Not Found", { status: 404 });
    }
  };
}

if (import.meta.main) {
  const kv = await Deno.openKv(); // Use default KV for main execution
  const mainHandler = createHandler(kv);
  Deno.serve({ port: PORT }, mainHandler);
  console.log(`Deno server running on http://localhost:${PORT}`);
}
