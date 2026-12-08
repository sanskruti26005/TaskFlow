
import { Router, Response } from "express";
import mongoose from "mongoose";
import { randomBytes } from "crypto";
import type { Server } from "socket.io";

import Board from "../models/Board.js";
import Column from "../models/Column.js";
import Task from "../models/Task.js";
import protect, { AuthRequest } from "../middleware/auth.js";

const router = Router();

// Create a new board
router.post("/", protect, async (req: AuthRequest, res: Response) => {
  const session = await mongoose.startSession();

  try {
    const { name, description } = req.body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      res.status(400).json({
        success: false,
        message: "Board name is required."
      });
      return;
    }

    if (name.trim().length > 100) {
      res.status(400).json({
        success: false,
        message: "Board name cannot exceed 100 characters."
      });
      return;
    }

    if (
      description !== undefined &&
      (typeof description !== "string" || description.length > 500)
    ) {
      res.status(400).json({
        success: false,
        message: "Description must be 500 characters or fewer."
      });
      return;
    }

    const userId = new mongoose.Types.ObjectId(req.userId);
    let createdBoard;

    await session.withTransaction(async () => {
      const [board] = await Board.create(
        [
          {
            name: name.trim(),
            description: description?.trim() || "",
            owner: userId,
            members: [userId]
          }
        ],
        { session }
      );

      await Column.insertMany(
        [
          { board: board._id, title: "To Do", order: 0 },
          { board: board._id, title: "In Progress", order: 1 },
          { board: board._id, title: "Done", order: 2 }
        ],
        { session }
      );

      createdBoard = board;
    });

    res.status(201).json({
      success: true,
      message: "Board created successfully.",
      board: createdBoard
    });
  } catch (error) {
    console.error("Create board error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to create board."
    });
  } finally {
    await session.endSession();
  }
});

// Get all boards
router.get("/", protect, async (req: AuthRequest, res: Response) => {
  try {
    const boards = await Board.find({
      members: req.userId
    })
      .populate("owner", "name email")
      .sort({ updatedAt: -1 });

    res.status(200).json({
      success: true,
      count: boards.length,
      boards
    });
  } catch (error) {
    console.error("Get boards error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch boards."
    });
  }
});

// Generate a board invitation link (owner only)
router.post(
  "/:boardId/invite",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);

      if (!mongoose.isValidObjectId(boardId)) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        owner: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or you are not the owner."
        });
        return;
      }

      if (!board.inviteCode) {
        board.inviteCode = randomBytes(24).toString("hex");
        await board.save();
      }

      res.status(200).json({
        success: true,
        message: "Invitation link generated successfully.",
        inviteCode: board.inviteCode
      });
    } catch (error) {
      console.error("Generate invite error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to generate invitation link."
      });
    }
  }
);

// Join a board using an invitation code
router.post(
  "/join/:inviteCode",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const inviteCode = String(req.params.inviteCode);

      const board = await Board.findOne({ inviteCode });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Invalid or expired invitation link."
        });
        return;
      }

      const userId = new mongoose.Types.ObjectId(req.userId);

      const alreadyMember = board.members.some(
        (memberId) => memberId.toString() === userId.toString()
      );

      if (!alreadyMember) {
        board.members.push(userId);
        await board.save();
      }

      res.status(200).json({
        success: true,
        message: alreadyMember
          ? "You are already a member of this board."
          : "You joined the board successfully.",
        board
      });
    } catch (error) {
      console.error("Join board error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to join board."
      });
    }
  }
);

// Get columns belonging to a board
router.get(
  "/:boardId/columns",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);

      if (!mongoose.isValidObjectId(boardId)) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const columns = await Column.find({
        board: boardId
      }).sort({ order: 1 });

      res.status(200).json({
        success: true,
        count: columns.length,
        columns
      });
    } catch (error) {
      console.error("Get columns error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch columns."
      });
    }
  }
);

// Create a column
router.post(
  "/:boardId/columns",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);
      const { title } = req.body;

      if (!mongoose.isValidObjectId(boardId)) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID."
        });
        return;
      }

      if (
        typeof title !== "string" ||
        title.trim().length === 0 ||
        title.trim().length > 50
      ) {
        res.status(400).json({
          success: false,
          message:
            "Column title is required and must be 50 characters or fewer."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const lastColumn = await Column.findOne({
        board: boardId
      }).sort({ order: -1 });

      const column = await Column.create({
        board: boardId,
        title: title.trim(),
        order: lastColumn ? lastColumn.order + 1 : 0
      });

      const io = req.app.get("io") as Server | undefined;

      io?.to(`board:${boardId}`).emit("column:created", {
        column
      });

      res.status(201).json({
        success: true,
        message: "Column created successfully.",
        column
      });
    } catch (error) {
      console.error("Create column error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to create column."
      });
    }
  }
);

// Rename a column
router.patch(
  "/:boardId/columns/:columnId",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);
      const columnId = String(req.params.columnId);
      const { title } = req.body;

      if (
        !mongoose.isValidObjectId(boardId) ||
        !mongoose.isValidObjectId(columnId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID or column ID."
        });
        return;
      }

      if (
        typeof title !== "string" ||
        title.trim().length === 0 ||
        title.trim().length > 50
      ) {
        res.status(400).json({
          success: false,
          message:
            "Column title is required and must be 50 characters or fewer."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const column = await Column.findOne({
        _id: columnId,
        board: boardId
      });

      if (!column) {
        res.status(404).json({
          success: false,
          message: "Column not found."
        });
        return;
      }

      column.title = title.trim();
      await column.save();

      const io = req.app.get("io") as Server | undefined;

      io?.to(`board:${boardId}`).emit("column:updated", {
        column
      });

      res.status(200).json({
        success: true,
        message: "Column renamed successfully.",
        column
      });
    } catch (error) {
      console.error("Rename column error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to rename column."
      });
    }
  }
);

// Delete an empty column
router.delete(
  "/:boardId/columns/:columnId",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);
      const columnId = String(req.params.columnId);

      if (
        !mongoose.isValidObjectId(boardId) ||
        !mongoose.isValidObjectId(columnId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID or column ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const column = await Column.findOne({
        _id: columnId,
        board: boardId
      });

      if (!column) {
        res.status(404).json({
          success: false,
          message: "Column not found."
        });
        return;
      }

      const taskCount = await Task.countDocuments({
        board: boardId,
        column: columnId
      });

      if (taskCount > 0) {
        res.status(400).json({
          success: false,
          message:
            "This column contains tasks. Move or delete its tasks before deleting the column."
        });
        return;
      }

      await Column.deleteOne({
        _id: columnId,
        board: boardId
      });

      const io = req.app.get("io") as Server | undefined;

      io?.to(`board:${boardId}`).emit("column:deleted", {
        columnId
      });

      res.status(200).json({
        success: true,
        message: "Column deleted successfully."
      });
    } catch (error) {
      console.error("Delete column error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to delete column."
      });
    }
  }
);

// Create a task
router.post(
  "/:boardId/tasks",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);
      const { columnId, title, description, labels, dueDate } = req.body;

      if (!mongoose.isValidObjectId(boardId)) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      if (!mongoose.isValidObjectId(columnId)) {
        res.status(400).json({
          success: false,
          message: "A valid column ID is required."
        });
        return;
      }

      const column = await Column.findOne({
        _id: columnId,
        board: boardId
      });

      if (!column) {
        res.status(404).json({
          success: false,
          message: "Column not found in this board."
        });
        return;
      }

      if (
        typeof title !== "string" ||
        title.trim().length === 0 ||
        title.trim().length > 150
      ) {
        res.status(400).json({
          success: false,
          message:
            "Task title is required and must be 150 characters or fewer."
        });
        return;
      }

      if (
        description !== undefined &&
        (typeof description !== "string" || description.length > 2000)
      ) {
        res.status(400).json({
          success: false,
          message: "Description must be 2000 characters or fewer."
        });
        return;
      }

      if (
        labels !== undefined &&
        (!Array.isArray(labels) ||
          !labels.every((label: unknown) => typeof label === "string"))
      ) {
        res.status(400).json({
          success: false,
          message: "Labels must be an array of strings."
        });
        return;
      }

      let parsedDueDate: Date | undefined;

      if (dueDate !== undefined && dueDate !== null && dueDate !== "") {
        parsedDueDate = new Date(dueDate);

        if (Number.isNaN(parsedDueDate.getTime())) {
          res.status(400).json({
            success: false,
            message: "Invalid due date."
          });
          return;
        }
      }

      const lastTask = await Task.findOne({
        board: boardId,
        column: columnId
      }).sort({ order: -1 });

      const task = await Task.create({
        board: new mongoose.Types.ObjectId(boardId),
        column: new mongoose.Types.ObjectId(columnId),
        title: title.trim(),
        description: description?.trim() || "",
        labels: labels || [],
        order: lastTask ? lastTask.order + 1 : 0,
        createdBy: new mongoose.Types.ObjectId(req.userId),
        ...(parsedDueDate ? { dueDate: parsedDueDate } : {})
      });

      const io = req.app.get("io") as Server | undefined;

      io?.to(`board:${boardId}`).emit("task:created", {
        task
      });

      res.status(201).json({
        success: true,
        message: "Task created successfully.",
        task
      });
    } catch (error) {
      console.error("Create task error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to create task."
      });
    }
  }
);

// Get all tasks
router.get(
  "/:boardId/tasks",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);

      if (!mongoose.isValidObjectId(boardId)) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const tasks = await Task.find({
        board: boardId
      })
        .populate("createdBy", "name email")
        .populate("assignedTo", "name email")
        .sort({ column: 1, order: 1 });

      res.status(200).json({
        success: true,
        count: tasks.length,
        tasks
      });
    } catch (error) {
      console.error("Get tasks error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch tasks."
      });
    }
  }
);

// Update a task
router.patch(
  "/:boardId/tasks/:taskId",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);
      const taskId = String(req.params.taskId);

      const {
        title,
        description,
        labels,
        dueDate,
        columnId,
        order
      } = req.body;

      if (
        !mongoose.isValidObjectId(boardId) ||
        !mongoose.isValidObjectId(taskId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID or task ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const task = await Task.findOne({
        _id: taskId,
        board: boardId
      });

      if (!task) {
        res.status(404).json({
          success: false,
          message: "Task not found."
        });
        return;
      }

      if (columnId !== undefined) {
        if (!mongoose.isValidObjectId(columnId)) {
          res.status(400).json({
            success: false,
            message: "Invalid destination column ID."
          });
          return;
        }

        const destinationColumn = await Column.findOne({
          _id: columnId,
          board: boardId
        });

        if (!destinationColumn) {
          res.status(404).json({
            success: false,
            message: "Destination column not found in this board."
          });
          return;
        }

        task.column = new mongoose.Types.ObjectId(columnId);
      }

      if (order !== undefined) {
        if (
          typeof order !== "number" ||
          !Number.isInteger(order) ||
          order < 0
        ) {
          res.status(400).json({
            success: false,
            message: "Task order must be a non-negative integer."
          });
          return;
        }

        task.order = order;
      }

      if (title !== undefined) {
        if (
          typeof title !== "string" ||
          title.trim().length === 0 ||
          title.trim().length > 150
        ) {
          res.status(400).json({
            success: false,
            message:
              "Task title is required and must be 150 characters or fewer."
          });
          return;
        }

        task.title = title.trim();
      }

      if (description !== undefined) {
        if (
          typeof description !== "string" ||
          description.length > 2000
        ) {
          res.status(400).json({
            success: false,
            message: "Description must be 2000 characters or fewer."
          });
          return;
        }

        task.description = description.trim();
      }

      if (labels !== undefined) {
        if (
          !Array.isArray(labels) ||
          !labels.every((label: unknown) => typeof label === "string")
        ) {
          res.status(400).json({
            success: false,
            message: "Labels must be an array of strings."
          });
          return;
        }

        task.labels = labels;
      }

      if (dueDate !== undefined) {
        if (dueDate === null || dueDate === "") {
          task.dueDate = undefined;
        } else {
          const parsedDueDate = new Date(dueDate);

          if (Number.isNaN(parsedDueDate.getTime())) {
            res.status(400).json({
              success: false,
              message: "Invalid due date."
            });
            return;
          }

          task.dueDate = parsedDueDate;
        }
      }

      await task.save();

      const io = req.app.get("io") as Server | undefined;

      io?.to(`board:${boardId}`).emit("task:moved", {
        task
      });

      res.status(200).json({
        success: true,
        message: "Task updated successfully.",
        task
      });
    } catch (error) {
      console.error("Update task error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to update task."
      });
    }
  }
);

// Delete a task
router.delete(
  "/:boardId/tasks/:taskId",
  protect,
  async (req: AuthRequest, res: Response) => {
    try {
      const boardId = String(req.params.boardId);
      const taskId = String(req.params.taskId);

      if (
        !mongoose.isValidObjectId(boardId) ||
        !mongoose.isValidObjectId(taskId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid board ID or task ID."
        });
        return;
      }

      const board = await Board.findOne({
        _id: boardId,
        members: req.userId
      });

      if (!board) {
        res.status(404).json({
          success: false,
          message: "Board not found or access denied."
        });
        return;
      }

      const task = await Task.findOneAndDelete({
        _id: taskId,
        board: boardId
      });

      if (!task) {
        res.status(404).json({
          success: false,
          message: "Task not found."
        });
        return;
      }

      const io = req.app.get("io") as Server | undefined;

      io?.to(`board:${boardId}`).emit("task:deleted", {
        taskId
      });

      res.status(200).json({
        success: true,
        message: "Task deleted successfully."
      });
    } catch (error) {
      console.error("Delete task error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to delete task."
      });
    }
  }
);

export default router;
