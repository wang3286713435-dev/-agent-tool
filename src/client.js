function joinUrl(baseUrl, pathname) {
  return `${String(baseUrl || "").replace(/\/$/, "")}${pathname}`;
}

export async function apiRequest(baseUrl, method, pathname, body) {
  const response = await fetch(joinUrl(baseUrl, pathname), {
    method,
    headers: {
      "content-type": "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let payload = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text };
    }
  }
  if (!response.ok) {
    const error = new Error(payload.error || `HTTP ${response.status}`);
    error.statusCode = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}
