import { getUser } from "@netlify/identity";
import { getStore } from "@netlify/blobs";

export default async (req, context) => {
  try {
    const user = await getUser();

    if (!user) {
      return Response.json(
        { error: "Please log in to ASTON." },
        { status: 401 }
      );
    }

    const store = getStore("aston-private-memory");
    const key = `user-${user.id}`;

    if (req.method === "GET") {
      const memory = await store.get(key, {
        type: "json"
      });

      return Response.json({
        memory: memory || []
      });
    }

    if (req.method === "POST") {
      const body = await req.json();

      if (!Array.isArray(body.memory)) {
        return Response.json(
          { error: "Invalid memory format." },
          { status: 400 }
        );
      }

      await store.setJSON(key, body.memory);

      return Response.json({
        success: true
      });
    }

    return new Response("Method not allowed", {
      status: 405
    });

  } catch (error) {
    console.error("Memory error:", error);

    return Response.json(
      { error: "Could not access ASTON memory." },
      { status: 500 }
    );
  }
};