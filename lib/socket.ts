"use client";

import { io, Socket } from "socket.io-client";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:4000";

let socket: Socket | null = null;

export function initializeSocket(token: string): Socket | null {
  if (!token) {
    console.warn("⚠️ Cannot initialize socket: No token provided");
    return null;
  }

  if (socket?.connected) {
    return socket;
  }

  // Disconnect existing socket if it exists but not connected
  if (socket) {
    socket.disconnect();
    socket = null;
  }

  try {
    socket = io(API_BASE, {
      transports: ["websocket", "polling"],
      auth: {
        token,
      },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      timeout: 20000,
    });

    socket.on("connect", () => {
      console.log("✅ Socket.IO connected (Doctor Web)");
    });

    socket.on("disconnect", (reason) => {
      console.log("🔌 Socket.IO disconnected (Doctor Web):", reason);
    });

    socket.on("connect_error", (error) => {
      // Only log if it's not a connection refused error (backend might be down)
      if (error.message && !error.message.includes("xhr poll error") && !error.message.includes("ECONNREFUSED")) {
        console.warn("⚠️ Socket.IO connection error (Doctor Web):", error.message);
      }
    });

    socket.on("error", (error) => {
      console.error("❌ Socket.IO error (Doctor Web):", error);
    });

    return socket;
  } catch (error) {
    console.error("❌ Failed to initialize socket:", error);
    return null;
  }
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function getSocket(): Socket | null {
  return socket;
}

// Event listeners helper
export function onSocketEvent(event: string, callback: (data: any) => void) {
  if (socket) {
    socket.on(event, callback);
  }
}

export function offSocketEvent(event: string, callback?: (data: any) => void) {
  if (socket) {
    if (callback) {
      socket.off(event, callback);
    } else {
      socket.off(event);
    }
  }
}


