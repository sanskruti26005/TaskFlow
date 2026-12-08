
import { Server, Socket } from "socket.io";
import type { Server as HttpServer } from "http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Board from "./models/Board.js";
import User from "./models/User.js";

interface JwtPayload {
  userId: string;
}

interface AuthenticatedSocket extends Socket {
  data: {
    userId?: string;
    userName?: string;
  };
}

interface OnlineUser {
  userId: string;
  userName: string;
}

const getTokenFromCookie = (
  cookieHeader?: string
): string | null => {
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";");

  const tokenCookie = cookies.find((cookie) =>
    cookie.trim().startsWith("token=")
  );

  if (!tokenCookie) return null;

  return decodeURIComponent(
    tokenCookie.trim().substring("token=".length)
  );
};

const getBoardRoom = (boardId: string): string =>
  `board:${boardId}`;

// Get unique users currently connected to a board.
const getOnlineUsers = async (
  io: Server,
  room: string,
  excludedSocketId?: string
): Promise<OnlineUser[]> => {
  const sockets = await io.in(room).fetchSockets();

  const users = new Map<string, OnlineUser>();

  for (const connectedSocket of sockets) {
    if (connectedSocket.id === excludedSocketId) {
      continue;
    }

    const userId = connectedSocket.data.userId;
    const userName = connectedSocket.data.userName;

    if (userId && userName) {
      users.set(userId, {
        userId,
        userName
      });
    }
  }

  return Array.from(users.values());
};

// Broadcast the current online-user list to a board.
const broadcastPresence = async (
  io: Server,
  room: string,
  boardId: string,
  excludedSocketId?: string
): Promise<void> => {
  const users = await getOnlineUsers(
    io,
    room,
    excludedSocketId
  );

  const broadcaster = excludedSocketId
    ? io.to(room).except(excludedSocketId)
    : io.to(room);

  broadcaster.emit("presence:update", {
    boardId,
    users
  });
};

const initializeSocket = (httpServer: HttpServer): Server => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true
    }
  });

  // Authenticate every socket connection using the existing JWT cookie.
  io.use(async (socket, next) => {
    try {
      const token = getTokenFromCookie(
        socket.handshake.headers.cookie
      );

      if (!token) {
        return next(new Error("Authentication required."));
      }

      const secret = process.env.JWT_SECRET;

      if (!secret) {
        return next(
          new Error("Server authentication configuration error.")
        );
      }

      const decoded = jwt.verify(token, secret) as JwtPayload;

      if (
        !decoded.userId ||
        !mongoose.isValidObjectId(decoded.userId)
      ) {
        return next(new Error("Invalid authentication token."));
      }

      const user = await User.findById(decoded.userId).select("name");

      if (!user) {
        return next(new Error("User account not found."));
      }

      const authenticatedSocket = socket as AuthenticatedSocket;

      authenticatedSocket.data.userId = user._id.toString();
      authenticatedSocket.data.userName = user.name;

      next();
    } catch {
      next(new Error("Invalid or expired authentication token."));
    }
  });

  io.on("connection", (socket) => {
    const authenticatedSocket = socket as AuthenticatedSocket;

    const userId = authenticatedSocket.data.userId!;
    const userName = authenticatedSocket.data.userName!;

    console.log(
      `Socket connected: ${userName} (${userId})`
    );

    // Join only boards where the authenticated user is a member or owner.
    socket.on("board:join", async (boardId: string) => {
      try {
        if (
          typeof boardId !== "string" ||
          !mongoose.isValidObjectId(boardId)
        ) {
          socket.emit("socket:error", {
            message: "Invalid board ID."
          });
          return;
        }

        const board = await Board.findOne({
          _id: boardId,
          $or: [
            { owner: userId },
            { members: userId }
          ]
        }).select("_id");

        if (!board) {
          socket.emit("socket:error", {
            message: "You are not authorized to access this board."
          });
          return;
        }

        const room = getBoardRoom(boardId);

        await socket.join(room);

        socket.emit("board:joined", {
          boardId,
          userId,
          userName
        });

        // Send the updated online-user list to everyone in the board.
        await broadcastPresence(io, room, boardId);

      } catch (error) {
        console.error("Socket board join error:", error);

        socket.emit("socket:error", {
          message: "Unable to join board room."
        });
      }
    });

    // Leave a board room.
    socket.on("board:leave", async (boardId: string) => {
      try {
        if (
          typeof boardId !== "string" ||
          !mongoose.isValidObjectId(boardId)
        ) {
          return;
        }

        const room = getBoardRoom(boardId);

        if (socket.rooms.has(room)) {
          await socket.leave(room);

          // Update presence after the socket leaves.
          // Other tabs belonging to the same user remain listed.
          await broadcastPresence(io, room, boardId);
        }
      } catch (error) {
        console.error("Socket board leave error:", error);
      }
    });

    // Handle disconnects while the socket still has its room information.
    socket.on("disconnecting", async (reason) => {
      console.log(
        `Socket disconnecting: ${userName} (${reason})`
      );

      const boardRooms = Array.from(socket.rooms).filter(
        (room) => room.startsWith("board:")
      );

      for (const room of boardRooms) {
        const boardId = room.substring("board:".length);

        try {
          // Exclude this socket so another tab for the same user
          // will keep that user in the online list.
          await broadcastPresence(
            io,
            room,
            boardId,
            socket.id
          );
        } catch (error) {
          console.error(
            "Presence disconnect update error:",
            error
          );
        }
      }
    });

    socket.on("disconnect", (reason) => {
      console.log(
        `Socket disconnected: ${userName} (${reason})`
      );
    });
  });

  return io;
};

export default initializeSocket;
