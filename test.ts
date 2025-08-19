import { INotification } from "./main.ts";

function addNotification(msg: INotification) {
  fetch("http://localhost:8802/notify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(msg),
  })
    .then((res) => res.text())
    .catch(console.error);
}

Deno.serve({ port: 8803 }, (req) => {
  const url = new URL(req.url);

  if (url.pathname === "/") {
    return new Response("Hello World!");
  }

  return new Response("Not Found", { status: 404 });
});

const id = await addNotification({
  url: "http://localhost:8803/",
  method: "GET",
  time: new Date().toISOString(),
});

console.log({ id });
