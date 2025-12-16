// API utility with automatic error handling
const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "https://d-kjyc.onrender.com";

export async function apiFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      credentials: "include", // Include cookies in requests
    });

    // Handle authentication errors
    if (response.status === 401) {
      const errorData = await response.json().catch(() => ({}));
      // Only redirect if it's actually an authentication error
      if (errorData.message && (errorData.message.includes("Authentication") || errorData.message.includes("token") || errorData.message.includes("Unauthorized"))) {
        if (typeof window !== "undefined") {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          window.location.href = "/";
        }
        throw new Error("Authentication failed");
      }
      // If it's a 401 but not an auth error, just throw the error without redirecting
      throw new Error(errorData.message || "Unauthorized");
    }

    return response;
  } catch (error: any) {
    if (error.message === "Authentication failed") {
      throw error;
    }
    console.error("API fetch error:", error);
    // Provide more helpful error messages for network errors
    if (error.name === "TypeError" && error.message.includes("fetch")) {
      throw new Error(`Network error: Unable to connect to server at ${API_BASE}. Please check if the server is running and the API_BASE URL is correct.`);
    }
    throw error;
  }
}

export async function apiGet<T = unknown>(endpoint: string): Promise<T> {
  const response = await apiFetch(endpoint, { method: "GET" });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error((errorData as any).message || `Failed to fetch: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function apiPost<T = unknown>(endpoint: string, data: unknown): Promise<T> {
  const response = await apiFetch(endpoint, {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error((errorData as any).message || `Failed to post: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function apiPut<T = unknown>(endpoint: string, data: unknown): Promise<T> {
  const response = await apiFetch(endpoint, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error((errorData as any).message || `Failed to update: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function apiPatch<T = unknown>(endpoint: string, data?: unknown): Promise<T> {
  const response = await apiFetch(endpoint, {
    method: "PATCH",
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error((errorData as any).message || `Failed to patch: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function apiDelete<T = unknown>(endpoint: string): Promise<T> {
  const response = await apiFetch(endpoint, { method: "DELETE" });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error((errorData as any).message || `Failed to delete: ${response.status}`);
  }
  return response.json() as Promise<T>;
}


