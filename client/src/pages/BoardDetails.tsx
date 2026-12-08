
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../lib/api";
import socket from "../lib/socket";

import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent
} from "@dnd-kit/core";

import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy
} from "@dnd-kit/sortable";

import { CSS } from "@dnd-kit/utilities";

interface Board {
  _id: string;
  name: string;
  description: string;
}

interface Column {
  _id: string;
  title: string;
  order: number;
}

interface Task {
  _id: string;
  board: string;
  column: string;
  title: string;
  description: string;
  labels: string[];
  order: number;
}

interface OnlineUser {
  userId: string;
  userName: string;
}

interface SortableTaskProps {
  task: Task;
  children: React.ReactNode;
}

function SortableTask({ task, children }: SortableTaskProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: task._id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: "grab",
    touchAction: "none"
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}

function DroppableColumn({
  columnId,
  children
}: {
  columnId: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: columnId
  });

  return (
    <section
      ref={setNodeRef}
      style={{
        ...styles.column,
        background: isOver ? "#e0e7ff" : "#eef2f7"
      }}
    >
      {children}
    </section>
  );
}

function BoardDetails() {
  const { boardId } = useParams();
  const navigate = useNavigate();

  const [board, setBoard] = useState<Board | null>(null);
  const [columns, setColumns] = useState<Column[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [taskError, setTaskError] = useState("");

  const [inviteLink, setInviteLink] = useState("");
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);

  const [activeColumnId, setActiveColumnId] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);

  const [editingTaskId, setEditingTaskId] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState("");

  const [newColumnTitle, setNewColumnTitle] = useState("");
  const [addingColumn, setAddingColumn] = useState(false);
  const [showColumnForm, setShowColumnForm] = useState(false);

  const [editingColumnId, setEditingColumnId] = useState("");
  const [editColumnTitle, setEditColumnTitle] = useState("");
  const [savingColumn, setSavingColumn] = useState(false);
  const [deletingColumnId, setDeletingColumnId] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8
      }
    })
  );

  useEffect(() => {
    const fetchBoardDetails = async () => {
      try {
        if (!boardId) {
          setError("Invalid board.");
          return;
        }

        const [
          boardsResponse,
          columnsResponse,
          tasksResponse
        ] = await Promise.all([
          api.get("/boards"),
          api.get(`/boards/${boardId}/columns`),
          api.get(`/boards/${boardId}/tasks`)
        ]);

        const selectedBoard = (
          boardsResponse.data.boards || []
        ).find((item: Board) => item._id === boardId);

        if (!selectedBoard) {
          setError("Board not found.");
          return;
        }

        setBoard(selectedBoard);
        setColumns(columnsResponse.data.columns || []);
        setTasks(tasksResponse.data.tasks || []);
      } catch (err: any) {
        if (err.response?.status === 401) {
          navigate("/login");
          return;
        }

        setError(
          err.response?.data?.message ||
          "Unable to load this board. Please try again."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchBoardDetails();
  }, [boardId, navigate]);

  // Real-time Socket.IO events
  useEffect(() => {
    if (!boardId) return;

    const handleConnect = () => {
      socket.emit("board:join", boardId);
    };

    const handleTaskMoved = (payload: any) => {
      const updatedTask: Task = payload.task ?? payload;

      setTasks((currentTasks) =>
        currentTasks.map((task) =>
          task._id === updatedTask._id
            ? { ...task, ...updatedTask }
            : task
        )
      );
    };

    const handleTaskCreated = (payload: any) => {
      const newTask: Task = payload.task ?? payload;

      setTasks((currentTasks) =>
        currentTasks.some((task) => task._id === newTask._id)
          ? currentTasks
          : [...currentTasks, newTask]
      );
    };

    const handleTaskDeleted = (payload: any) => {
      const taskId =
        typeof payload === "string" ? payload : payload.taskId;

      setTasks((currentTasks) =>
        currentTasks.filter((task) => task._id !== taskId)
      );
    };

    const handleColumnCreated = (payload: any) => {
      const newColumn: Column = payload.column ?? payload;

      setColumns((currentColumns) =>
        currentColumns.some(
          (column) => column._id === newColumn._id
        )
          ? currentColumns
          : [...currentColumns, newColumn].sort(
              (a, b) => a.order - b.order
            )
      );
    };

    const handleColumnUpdated = (payload: any) => {
      const updatedColumn: Column = payload.column ?? payload;

      setColumns((currentColumns) =>
        currentColumns.map((column) =>
          column._id === updatedColumn._id
            ? updatedColumn
            : column
        )
      );
    };

    const handleColumnDeleted = (payload: any) => {
      const columnId =
        typeof payload === "string" ? payload : payload.columnId;

      setColumns((currentColumns) =>
        currentColumns.filter(
          (column) => column._id !== columnId
        )
      );
    };

    const handlePresenceUpdate = (payload: {
      boardId: string;
      users: OnlineUser[];
    }) => {
      if (payload.boardId === boardId) {
        setOnlineUsers(payload.users || []);
      }
    };

    socket.on("connect", handleConnect);

    socket.on("task:moved", handleTaskMoved);
    socket.on("task:created", handleTaskCreated);
    socket.on("task:deleted", handleTaskDeleted);

    socket.on("column:created", handleColumnCreated);
    socket.on("column:updated", handleColumnUpdated);
    socket.on("column:deleted", handleColumnDeleted);

    socket.on("presence:update", handlePresenceUpdate);

    socket.connect();

    return () => {
      socket.emit("board:leave", boardId);

      socket.off("connect", handleConnect);

      socket.off("task:moved", handleTaskMoved);
      socket.off("task:created", handleTaskCreated);
      socket.off("task:deleted", handleTaskDeleted);

      socket.off("column:created", handleColumnCreated);
      socket.off("column:updated", handleColumnUpdated);
      socket.off("column:deleted", handleColumnDeleted);

      socket.off("presence:update", handlePresenceUpdate);

      socket.disconnect();
      setOnlineUsers([]);
    };
  }, [boardId]);

  // Generate a board invitation link.
  const handleGenerateInvite = async () => {
    if (!boardId) return;

    try {
      setGeneratingInvite(true);
      setInviteError("");
      setInviteCopied(false);

      const response = await api.post(
        `/boards/${boardId}/invite`
      );

      const inviteCode = response.data.inviteCode;

      if (!inviteCode) {
        throw new Error("The server did not return an invitation code.");
      }

      const link = `${window.location.origin}/join/${inviteCode}`;

      setInviteLink(link);
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setInviteError(
        err.response?.data?.message ||
        err.message ||
        "Unable to generate invitation link."
      );
    } finally {
      setGeneratingInvite(false);
    }
  };

  // Copy the invitation link.
  const handleCopyInvite = async () => {
    if (!inviteLink) return;

    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteCopied(true);
    } catch {
      setInviteError(
        "Unable to copy automatically. Please select and copy the link."
      );
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id || !boardId) return;

    const activeTask = tasks.find(
      (task) => task._id === String(active.id)
    );

    if (!activeTask) return;

    const overTask = tasks.find(
      (task) => task._id === String(over.id)
    );

    const destinationColumnId = overTask
      ? overTask.column
      : String(over.id);

    const destinationColumn = columns.find(
      (column) => column._id === destinationColumnId
    );

    if (!overTask && !destinationColumn) return;

    const destinationTasks = tasks
      .filter(
        (task) =>
          task.column === destinationColumnId &&
          task._id !== activeTask._id
      )
      .sort((a, b) => a.order - b.order);

    const targetIndex = overTask
      ? destinationTasks.findIndex(
          (task) => task._id === overTask._id
        )
      : destinationTasks.length;

    const newOrder =
      targetIndex < 0 ? destinationTasks.length : targetIndex;

    const originalTasks = [...tasks];

    const updatedTasks = tasks.map((task) => {
      if (task._id === activeTask._id) {
        return {
          ...task,
          column: destinationColumnId,
          order: newOrder
        };
      }

      return task;
    });

    setTasks(updatedTasks);

    try {
      const response = await api.patch(
        `/boards/${boardId}/tasks/${activeTask._id}`,
        {
          columnId: destinationColumnId,
          order: newOrder
        }
      );

      const updatedTask = response.data.task ?? response.data;

      setTasks((currentTasks) =>
        currentTasks.map((task) =>
          task._id === activeTask._id
            ? {
                ...task,
                ...updatedTask,
                column: destinationColumnId,
                order: newOrder
              }
            : task
        )
      );
    } catch (err) {
      console.error("Failed to move task:", err);
      setTasks(originalTasks);
      alert("Could not move task. Please try again.");
    }
  };

  const handleCreateTask = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!boardId || !activeColumnId || !taskTitle.trim()) {
      setTaskError("Please enter a task title.");
      return;
    }

    try {
      setCreatingTask(true);
      setTaskError("");

      const response = await api.post(
        `/boards/${boardId}/tasks`,
        {
          columnId: activeColumnId,
          title: taskTitle.trim(),
          description: taskDescription.trim()
        }
      );

      const newTask: Task = response.data.task;

      setTasks((previousTasks) =>
        previousTasks.some((task) => task._id === newTask._id)
          ? previousTasks
          : [...previousTasks, newTask]
      );

      setTaskTitle("");
      setTaskDescription("");
      setActiveColumnId("");
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setTaskError(
        err.response?.data?.message ||
        "Unable to create task. Please try again."
      );
    } finally {
      setCreatingTask(false);
    }
  };

  const startEditingTask = (task: Task) => {
    setEditingTaskId(task._id);
    setEditTitle(task.title);
    setEditDescription(task.description || "");
    setTaskError("");
  };

  const handleUpdateTask = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!boardId || !editingTaskId || !editTitle.trim()) {
      setTaskError("Task title is required.");
      return;
    }

    try {
      setSavingEdit(true);
      setTaskError("");

      const response = await api.patch(
        `/boards/${boardId}/tasks/${editingTaskId}`,
        {
          title: editTitle.trim(),
          description: editDescription.trim()
        }
      );

      const updatedTask: Task =
        response.data.task ?? response.data;

      setTasks((previousTasks) =>
        previousTasks.map((task) =>
          task._id === editingTaskId ? updatedTask : task
        )
      );

      setEditingTaskId("");
      setEditTitle("");
      setEditDescription("");
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setTaskError(
        err.response?.data?.message ||
        "Unable to update task. Please try again."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!boardId) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this task?"
    );

    if (!confirmed) return;

    try {
      setDeletingTaskId(taskId);
      setTaskError("");

      await api.delete(`/boards/${boardId}/tasks/${taskId}`);

      setTasks((previousTasks) =>
        previousTasks.filter((task) => task._id !== taskId)
      );

      if (editingTaskId === taskId) {
        setEditingTaskId("");
      }
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setTaskError(
        err.response?.data?.message ||
        "Unable to delete task. Please try again."
      );
    } finally {
      setDeletingTaskId("");
    }
  };

  const handleCreateColumn = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!boardId || !newColumnTitle.trim()) return;

    try {
      setAddingColumn(true);
      setTaskError("");

      const response = await api.post(
        `/boards/${boardId}/columns`,
        { title: newColumnTitle.trim() }
      );

      setColumns((previousColumns) =>
        previousColumns.some(
          (column) => column._id === response.data.column._id
        )
          ? previousColumns
          : [...previousColumns, response.data.column].sort(
              (a, b) => a.order - b.order
            )
      );

      setNewColumnTitle("");
      setShowColumnForm(false);
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setTaskError(
        err.response?.data?.message ||
        "Unable to create column. Please try again."
      );
    } finally {
      setAddingColumn(false);
    }
  };

  const startEditingColumn = (column: Column) => {
    setEditingColumnId(column._id);
    setEditColumnTitle(column.title);
    setTaskError("");
  };

  const handleRenameColumn = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!boardId || !editingColumnId || !editColumnTitle.trim()) {
      setTaskError("Column title is required.");
      return;
    }

    try {
      setSavingColumn(true);
      setTaskError("");

      const response = await api.patch(
        `/boards/${boardId}/columns/${editingColumnId}`,
        { title: editColumnTitle.trim() }
      );

      setColumns((previousColumns) =>
        previousColumns.map((column) =>
          column._id === editingColumnId
            ? response.data.column
            : column
        )
      );

      setEditingColumnId("");
      setEditColumnTitle("");
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setTaskError(
        err.response?.data?.message ||
        "Unable to rename column. Please try again."
      );
    } finally {
      setSavingColumn(false);
    }
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (!boardId) return;

    const columnTasks = tasks.filter(
      (task) => task.column === columnId
    );

    if (columnTasks.length > 0) {
      setTaskError(
        "This column contains tasks. Delete or move its tasks first."
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this column?"
    );

    if (!confirmed) return;

    try {
      setDeletingColumnId(columnId);
      setTaskError("");

      await api.delete(
        `/boards/${boardId}/columns/${columnId}`
      );

      setColumns((previousColumns) =>
        previousColumns.filter(
          (column) => column._id !== columnId
        )
      );

      if (editingColumnId === columnId) {
        setEditingColumnId("");
      }
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setTaskError(
        err.response?.data?.message ||
        "Unable to delete column. Please try again."
      );
    } finally {
      setDeletingColumnId("");
    }
  };

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      navigate("/login");
    }
  };

  if (loading) {
    return <main style={styles.center}>Loading board...</main>;
  }

  if (error || !board) {
    return (
      <main style={styles.center}>
        <h2>Unable to open board</h2>
        <p>{error || "Board not found."}</p>
        <button
          style={styles.button}
          onClick={() => navigate("/boards")}
        >
          Back to Boards
        </button>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.logo}>TaskFlow</h1>
          <p style={styles.subtitle}>Project workspace</p>
        </div>

        <button style={styles.logoutButton} onClick={handleLogout}>
          Log out
        </button>
      </header>

      <section style={styles.content}>
        <button
          style={styles.backButton}
          onClick={() => navigate("/boards")}
        >
          ← Back to Boards
        </button>

        <div style={styles.boardHeader}>
          <div>
            <h2 style={styles.heading}>{board.name}</h2>
            <p style={styles.description}>
              {board.description || "Manage your project tasks here."}
            </p>
          </div>

          <button
            style={styles.inviteButton}
            onClick={handleGenerateInvite}
            disabled={generatingInvite}
          >
            {generatingInvite
              ? "Generating..."
              : "＋ Invite Members"}
          </button>
        </div>

        {inviteLink && (
          <section style={styles.inviteSection}>
            <strong style={styles.inviteTitle}>
              Board invitation link
            </strong>

            <p style={styles.inviteDescription}>
              Share this link with people you want to invite to this board.
            </p>

            <div style={styles.inviteLinkRow}>
              <input
                style={styles.inviteInput}
                value={inviteLink}
                readOnly
                onFocus={(event) => event.target.select()}
              />

              <button
                style={styles.copyButton}
                onClick={handleCopyInvite}
              >
                {inviteCopied ? "Copied!" : "Copy link"}
              </button>
            </div>
          </section>
        )}

        {inviteError && (
          <p style={styles.errorMessage}>{inviteError}</p>
        )}

        <section style={styles.presenceSection}>
          <div style={styles.presenceHeading}>
            <span style={styles.onlineDot} />
            <strong>Online now</strong>
            <span style={styles.onlineCount}>
              {onlineUsers.length}
            </span>
          </div>

          {onlineUsers.length > 0 ? (
            <div style={styles.onlineUsers}>
              {onlineUsers.map((user) => (
                <div key={user.userId} style={styles.onlineUser}>
                  <span style={styles.userAvatar}>
                    {user.userName
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                  <span style={styles.onlineUserName}>
                    {user.userName}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p style={styles.noOnlineUsers}>
              Waiting for board members...
            </p>
          )}
        </section>

        {taskError && (
          <p style={styles.errorMessage}>{taskError}</p>
        )}

        <div style={styles.columnsContainer}>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            {columns.map((column) => {
              const columnTasks = tasks
                .filter((task) => task.column === column._id)
                .sort((a, b) => a.order - b.order);

              return (
                <DroppableColumn
                  key={column._id}
                  columnId={column._id}
                >
                  <div style={styles.columnHeader}>
                    {editingColumnId === column._id ? (
                      <form
                        onSubmit={handleRenameColumn}
                        style={styles.renameForm}
                      >
                        <input
                          style={styles.taskInput}
                          value={editColumnTitle}
                          onChange={(event) =>
                            setEditColumnTitle(event.target.value)
                          }
                          maxLength={50}
                          required
                          autoFocus
                        />

                        <button
                          type="submit"
                          style={styles.smallSaveButton}
                          disabled={savingColumn}
                        >
                          {savingColumn ? "Saving..." : "Save"}
                        </button>

                        <button
                          type="button"
                          style={styles.smallCancelButton}
                          onClick={() => setEditingColumnId("")}
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        <div style={styles.columnHeadingGroup}>
                          <h3 style={styles.columnTitle}>
                            {column.title}
                          </h3>

                          <span style={styles.columnCount}>
                            {columnTasks.length}
                          </span>
                        </div>

                        <div style={styles.columnActions}>
                          <button
                            style={styles.columnEditButton}
                            onClick={() => startEditingColumn(column)}
                          >
                            Rename
                          </button>

                          <button
                            style={styles.columnDeleteButton}
                            onClick={() => handleDeleteColumn(column._id)}
                            disabled={deletingColumnId === column._id}
                          >
                            {deletingColumnId === column._id
                              ? "..."
                              : "Delete"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <div style={styles.taskList}>
                    <SortableContext
                      items={columnTasks.map((task) => task._id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {columnTasks.length === 0 ? (
                        <div style={styles.emptyColumn}>
                          No tasks yet
                        </div>
                      ) : (
                        columnTasks.map((task) => (
                          <SortableTask key={task._id} task={task}>
                            <article style={styles.taskCard}>
                              {editingTaskId === task._id ? (
                                <form
                                  onSubmit={handleUpdateTask}
                                  style={styles.taskForm}
                                >
                                  <input
                                    style={styles.taskInput}
                                    value={editTitle}
                                    onChange={(event) =>
                                      setEditTitle(event.target.value)
                                    }
                                    placeholder="Task title"
                                    maxLength={150}
                                    required
                                  />

                                  <textarea
                                    style={styles.taskTextarea}
                                    value={editDescription}
                                    onChange={(event) =>
                                      setEditDescription(event.target.value)
                                    }
                                    placeholder="Task description"
                                    maxLength={2000}
                                    rows={3}
                                  />

                                  <button
                                    type="submit"
                                    style={styles.addTaskButton}
                                    disabled={savingEdit}
                                  >
                                    {savingEdit
                                      ? "Saving..."
                                      : "Save Changes"}
                                  </button>

                                  <button
                                    type="button"
                                    style={styles.cancelButton}
                                    onClick={() => setEditingTaskId("")}
                                  >
                                    Cancel
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <h4 style={styles.taskTitle}>
                                    {task.title}
                                  </h4>

                                  {task.description && (
                                    <p style={styles.taskDescription}>
                                      {task.description}
                                    </p>
                                  )}

                                  {task.labels?.length > 0 && (
                                    <div style={styles.labels}>
                                      {task.labels.map((label, index) => (
                                        <span
                                          key={index}
                                          style={styles.label}
                                        >
                                          {label}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  <div style={styles.taskActions}>
                                    <button
                                      style={styles.editButton}
                                      onClick={() => startEditingTask(task)}
                                    >
                                      Edit
                                    </button>

                                    <button
                                      style={styles.deleteButton}
                                      onClick={() =>
                                        handleDeleteTask(task._id)
                                      }
                                      disabled={deletingTaskId === task._id}
                                    >
                                      {deletingTaskId === task._id
                                        ? "Deleting..."
                                        : "Delete"}
                                    </button>
                                  </div>
                                </>
                              )}
                            </article>
                          </SortableTask>
                        ))
                      )}
                    </SortableContext>
                  </div>

                  {activeColumnId === column._id ? (
                    <form
                      onSubmit={handleCreateTask}
                      style={styles.taskForm}
                    >
                      <input
                        style={styles.taskInput}
                        type="text"
                        placeholder="Task title"
                        value={taskTitle}
                        onChange={(event) =>
                          setTaskTitle(event.target.value)
                        }
                        maxLength={150}
                        required
                        autoFocus
                      />

                      <textarea
                        style={styles.taskTextarea}
                        placeholder="Description (optional)"
                        value={taskDescription}
                        onChange={(event) =>
                          setTaskDescription(event.target.value)
                        }
                        maxLength={2000}
                        rows={3}
                      />

                      <button
                        type="submit"
                        style={styles.addTaskButton}
                        disabled={creatingTask}
                      >
                        {creatingTask ? "Adding..." : "Save Task"}
                      </button>

                      <button
                        type="button"
                        style={styles.cancelButton}
                        onClick={() => {
                          setActiveColumnId("");
                          setTaskTitle("");
                          setTaskDescription("");
                          setTaskError("");
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      style={styles.newTaskButton}
                      onClick={() => {
                        setActiveColumnId(column._id);
                        setTaskError("");
                      }}
                    >
                      + Add Task
                    </button>
                  )}
                </DroppableColumn>
              );
            })}
          </DndContext>

          <section style={styles.addColumnSection}>
            {showColumnForm ? (
              <form
                onSubmit={handleCreateColumn}
                style={styles.columnForm}
              >
                <input
                  style={styles.taskInput}
                  value={newColumnTitle}
                  onChange={(event) =>
                    setNewColumnTitle(event.target.value)
                  }
                  placeholder="Column name"
                  maxLength={50}
                  required
                  autoFocus
                />

                <button
                  type="submit"
                  style={styles.addTaskButton}
                  disabled={addingColumn}
                >
                  {addingColumn ? "Adding..." : "Add Column"}
                </button>

                <button
                  type="button"
                  style={styles.cancelButton}
                  onClick={() => {
                    setShowColumnForm(false);
                    setNewColumnTitle("");
                  }}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                style={styles.addColumnButton}
                onClick={() => {
                  setShowColumnForm(true);
                  setTaskError("");
                }}
              >
                + Add Column
              </button>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f8fafc",
    color: "#0f172a"
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "22px 6%",
    background: "#ffffff",
    borderBottom: "1px solid #e2e8f0"
  },
  logo: {
    margin: 0,
    color: "#4f46e5",
    fontSize: "27px",
    fontWeight: 800
  },
  subtitle: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "13px"
  },
  logoutButton: {
    padding: "10px 16px",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    background: "#ffffff",
    color: "#334155",
    fontWeight: 600,
    cursor: "pointer"
  },
  content: {
    maxWidth: "1200px",
    margin: "0 auto",
    padding: "35px 24px"
  },
  backButton: {
    padding: "9px 0",
    border: "none",
    background: "transparent",
    color: "#4f46e5",
    fontWeight: 600,
    cursor: "pointer"
  },
  boardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "16px",
    margin: "25px 0 20px"
  },
  heading: {
    margin: 0,
    fontSize: "30px",
    fontWeight: 800
  },
  description: {
    marginTop: "9px",
    color: "#64748b"
  },
  inviteButton: {
    padding: "11px 17px",
    border: "none",
    borderRadius: "8px",
    background: "#4f46e5",
    color: "#ffffff",
    fontWeight: 700,
    cursor: "pointer"
  },
  inviteSection: {
    padding: "16px",
    marginBottom: "18px",
    background: "#eef2ff",
    border: "1px solid #c7d2fe",
    borderRadius: "10px"
  },
  inviteTitle: {
    display: "block",
    color: "#3730a3",
    fontSize: "14px"
  },
  inviteDescription: {
    margin: "7px 0 12px",
    color: "#475569",
    fontSize: "13px"
  },
  inviteLinkRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px"
  },
  inviteInput: {
    flex: "1 1 250px",
    minWidth: 0,
    boxSizing: "border-box",
    padding: "10px",
    border: "1px solid #c7d2fe",
    borderRadius: "7px",
    background: "#ffffff",
    color: "#334155",
    fontSize: "13px"
  },
  copyButton: {
    padding: "10px 16px",
    border: "none",
    borderRadius: "7px",
    background: "#3730a3",
    color: "#ffffff",
    fontWeight: 600,
    cursor: "pointer"
  },
  presenceSection: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "14px",
    padding: "14px 16px",
    marginBottom: "25px",
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "10px"
  },
  presenceHeading: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "#334155"
  },
  onlineDot: {
    width: "9px",
    height: "9px",
    borderRadius: "50%",
    background: "#22c55e",
    display: "inline-block"
  },
  onlineCount: {
    padding: "3px 8px",
    borderRadius: "20px",
    background: "#dcfce7",
    color: "#166534",
    fontSize: "12px",
    fontWeight: 700
  },
  onlineUsers: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "12px"
  },
  onlineUser: {
    display: "flex",
    alignItems: "center",
    gap: "6px"
  },
  userAvatar: {
    width: "27px",
    height: "27px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "50%",
    background: "#e0e7ff",
    color: "#4338ca",
    fontSize: "12px",
    fontWeight: 700
  },
  onlineUserName: {
    color: "#475569",
    fontSize: "12px",
    fontWeight: 600
  },
  noOnlineUsers: {
    margin: 0,
    color: "#94a3b8",
    fontSize: "12px"
  },
  columnsContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
    gap: "20px",
    alignItems: "start"
  },
  column: {
    minHeight: "230px",
    padding: "17px",
    background: "#eef2f7",
    borderRadius: "12px"
  },
  columnHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "8px",
    marginBottom: "18px",
    flexWrap: "wrap"
  },
  columnHeadingGroup: {
    display: "flex",
    alignItems: "center",
    gap: "9px"
  },
  columnTitle: {
    margin: 0,
    fontSize: "16px",
    fontWeight: 700
  },
  columnCount: {
    padding: "4px 9px",
    borderRadius: "20px",
    background: "#ffffff",
    color: "#64748b",
    fontSize: "12px"
  },
  columnActions: {
    display: "flex",
    gap: "5px"
  },
  columnEditButton: {
    padding: "5px 8px",
    border: "none",
    borderRadius: "5px",
    background: "#e0e7ff",
    color: "#4338ca",
    fontSize: "11px",
    fontWeight: 600,
    cursor: "pointer"
  },
  columnDeleteButton: {
    padding: "5px 8px",
    border: "none",
    borderRadius: "5px",
    background: "#fee2e2",
    color: "#b91c1c",
    fontSize: "11px",
    fontWeight: 600,
    cursor: "pointer"
  },
  renameForm: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    width: "100%"
  },
  smallSaveButton: {
    padding: "7px 9px",
    border: "none",
    borderRadius: "5px",
    background: "#4f46e5",
    color: "#ffffff",
    cursor: "pointer"
  },
  smallCancelButton: {
    padding: "7px 9px",
    border: "none",
    borderRadius: "5px",
    background: "#e2e8f0",
    color: "#334155",
    cursor: "pointer"
  },
  taskList: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    minHeight: "60px"
  },
  taskCard: {
    padding: "14px",
    background: "#ffffff",
    borderRadius: "9px",
    border: "1px solid #e2e8f0",
    boxShadow: "0 1px 2px rgba(0,0,0,0.04)"
  },
  taskTitle: {
    margin: 0,
    fontSize: "14px",
    fontWeight: 700
  },
  taskDescription: {
    margin: "8px 0 0",
    color: "#64748b",
    fontSize: "13px",
    whiteSpace: "pre-wrap"
  },
  labels: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    marginTop: "10px"
  },
  label: {
    padding: "4px 8px",
    borderRadius: "5px",
    background: "#e0e7ff",
    color: "#4338ca",
    fontSize: "11px"
  },
  taskActions: {
    display: "flex",
    gap: "8px",
    marginTop: "12px"
  },
  editButton: {
    padding: "6px 12px",
    border: "none",
    borderRadius: "6px",
    background: "#e0e7ff",
    color: "#4338ca",
    fontWeight: 600,
    cursor: "pointer"
  },
  deleteButton: {
    padding: "6px 12px",
    border: "none",
    borderRadius: "6px",
    background: "#fee2e2",
    color: "#b91c1c",
    fontWeight: 600,
    cursor: "pointer"
  },
  emptyColumn: {
    padding: "25px 12px",
    border: "1px dashed #cbd5e1",
    borderRadius: "9px",
    color: "#94a3b8",
    textAlign: "center",
    fontSize: "13px"
  },
  newTaskButton: {
    width: "100%",
    marginTop: "12px",
    padding: "10px",
    border: "none",
    borderRadius: "7px",
    background: "transparent",
    color: "#64748b",
    textAlign: "left",
    fontWeight: 600,
    cursor: "pointer"
  },
  taskForm: {
    display: "flex",
    flexDirection: "column",
    gap: "9px",
    marginTop: "12px"
  },
  taskInput: {
    width: "100%",
    boxSizing: "border-box",
    padding: "11px",
    border: "1px solid #cbd5e1",
    borderRadius: "7px",
    fontSize: "13px"
  },
  taskTextarea: {
    width: "100%",
    boxSizing: "border-box",
    padding: "11px",
    border: "1px solid #cbd5e1",
    borderRadius: "7px",
    fontSize: "13px",
    resize: "vertical"
  },
  addTaskButton: {
    padding: "10px",
    border: "none",
    borderRadius: "7px",
    background: "#4f46e5",
    color: "#ffffff",
    fontWeight: 600,
    cursor: "pointer"
  },
  cancelButton: {
    padding: "8px",
    border: "none",
    background: "transparent",
    color: "#64748b",
    cursor: "pointer"
  },
  addColumnSection: {
    minHeight: "70px",
    padding: "17px",
    border: "1px dashed #cbd5e1",
    borderRadius: "12px",
    background: "#ffffff"
  },
  addColumnButton: {
    width: "100%",
    padding: "12px",
    border: "none",
    background: "transparent",
    color: "#4f46e5",
    fontWeight: 700,
    textAlign: "left",
    cursor: "pointer"
  },
  columnForm: {
    display: "flex",
    flexDirection: "column",
    gap: "9px"
  },
  errorMessage: {
    padding: "10px",
    color: "#b91c1c",
    background: "#fee2e2",
    borderRadius: "7px"
  },
  center: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    color: "#334155"
  },
  button: {
    padding: "11px 18px",
    border: "none",
    borderRadius: "8px",
    background: "#4f46e5",
    color: "#ffffff",
    fontWeight: 600,
    cursor: "pointer"
  }
};

export default BoardDetails;
