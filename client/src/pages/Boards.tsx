
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import api from "../lib/api";

interface Board {
  _id: string;
  name: string;
  description: string;
  owner: {
    name: string;
    email: string;
  };
  createdAt?: string;
}

function Boards() {
  const navigate = useNavigate();

  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchBoards = async () => {
    try {
      const response = await api.get("/boards");
      setBoards(response.data.boards || []);
    } catch (err: any) {
      if (err.response?.status === 401) {
        navigate("/login");
        return;
      }

      setError("Unable to load boards. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBoards();
  }, []);

  const handleCreateBoard = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Please enter a board name.");
      return;
    }

    setCreating(true);

    try {
      const response = await api.post("/boards", {
        name: name.trim(),
        description: description.trim()
      });

      const newBoard = response.data.board;

      setBoards((currentBoards) => [
        newBoard,
        ...currentBoards
      ]);

      setName("");
      setDescription("");
      setShowForm(false);
    } catch (err: any) {
      setError(
        err.response?.data?.message || "Unable to create board."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      navigate("/login");
    }
  };

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.logo}>TaskFlow</h1>
          <p style={styles.subtitle}>Your project workspace</p>
        </div>

        <button
          style={styles.logoutButton}
          onClick={handleLogout}
        >
          Log out
        </button>
      </header>

      <section style={styles.content}>
        <div style={styles.titleRow}>
          <div>
            <h2 style={styles.heading}>Your boards</h2>
            <p style={styles.description}>
              Organize your projects and collaborate with your team.
            </p>
          </div>

          <button
            style={styles.createButton}
            onClick={() => {
              setShowForm((current) => !current);
              setError("");
            }}
          >
            + Create board
          </button>
        </div>

        {error && <div style={styles.error}>{error}</div>}

        {showForm && (
          <form
            style={styles.form}
            onSubmit={handleCreateBoard}
          >
            <h3 style={styles.formTitle}>Create a new board</h3>

            <label style={styles.label} htmlFor="board-name">
              Board name
            </label>

            <input
              id="board-name"
              style={styles.input}
              placeholder="e.g. College Project"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              required
            />

            <label
              style={styles.label}
              htmlFor="board-description"
            >
              Description
            </label>

            <textarea
              id="board-description"
              style={styles.textarea}
              placeholder="What is this board for?"
              value={description}
              onChange={(event) =>
                setDescription(event.target.value)
              }
              maxLength={500}
              rows={3}
            />

            <div style={styles.formActions}>
              <button
                type="button"
                style={styles.cancelButton}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                style={styles.createButton}
                disabled={creating}
              >
                {creating ? "Creating..." : "Create board"}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p style={styles.loading}>Loading your boards...</p>
        ) : boards.length === 0 ? (
          <div style={styles.emptyState}>
            <div style={styles.emptyIcon}>▦</div>

            <h3 style={styles.emptyTitle}>No boards yet</h3>

            <p style={styles.emptyText}>
              Create your first board to start organizing tasks.
            </p>

            <button
              style={styles.createButton}
              onClick={() => setShowForm(true)}
            >
              Create your first board
            </button>
          </div>
        ) : (
          <div style={styles.grid}>
            {boards.map((board) => (
              <article
                key={board._id}
                style={{
                  ...styles.boardCard,
                  cursor: "pointer"
                }}
                onClick={() =>
                  navigate(`/boards/${board._id}`)
                }
              >
                <div style={styles.cardIcon}>▦</div>

                <h3 style={styles.cardTitle}>{board.name}</h3>

                <p style={styles.cardDescription}>
                  {board.description || "No description provided."}
                </p>

                <div style={styles.cardFooter}>
                  <span>Project board</span>
                  <span>Open →</span>
                </div>
              </article>
            ))}
          </div>
        )}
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
    fontWeight: 600
  },
  content: {
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "42px 24px"
  },
  titleRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "20px",
    marginBottom: "30px"
  },
  heading: {
    margin: 0,
    fontSize: "30px",
    fontWeight: 800
  },
  description: {
    margin: "9px 0 0",
    color: "#64748b"
  },
  createButton: {
    padding: "12px 18px",
    border: "none",
    borderRadius: "9px",
    background: "#4f46e5",
    color: "#ffffff",
    fontWeight: 600,
    whiteSpace: "nowrap"
  },
  form: {
    maxWidth: "550px",
    padding: "24px",
    marginBottom: "30px",
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    boxShadow: "0 8px 25px rgba(15, 23, 42, 0.04)"
  },
  formTitle: {
    margin: "0 0 20px",
    fontSize: "20px"
  },
  label: {
    display: "block",
    margin: "14px 0 7px",
    fontSize: "14px",
    fontWeight: 600
  },
  input: {
    width: "100%",
    padding: "12px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    outlineColor: "#6366f1"
  },
  textarea: {
    width: "100%",
    padding: "12px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    resize: "vertical",
    outlineColor: "#6366f1"
  },
  formActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "20px"
  },
  cancelButton: {
    padding: "11px 16px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    background: "#ffffff",
    color: "#334155",
    fontWeight: 600
  },
  error: {
    padding: "12px",
    marginBottom: "20px",
    borderRadius: "8px",
    background: "#fef2f2",
    color: "#b91c1c"
  },
  loading: {
    padding: "30px 0",
    color: "#64748b"
  },
  emptyState: {
    padding: "65px 20px",
    textAlign: "center",
    background: "#ffffff",
    border: "1px dashed #cbd5e1",
    borderRadius: "16px"
  },
  emptyIcon: {
    fontSize: "42px",
    color: "#6366f1"
  },
  emptyTitle: {
    margin: "16px 0 8px",
    fontSize: "22px"
  },
  emptyText: {
    margin: "0 0 22px",
    color: "#64748b"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
    gap: "20px"
  },
  boardCard: {
    padding: "22px",
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    boxShadow: "0 5px 20px rgba(15, 23, 42, 0.03)"
  },
  cardIcon: {
    width: "42px",
    height: "42px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "10px",
    background: "#eef2ff",
    color: "#4f46e5",
    fontSize: "22px"
  },
  cardTitle: {
    margin: "18px 0 8px",
    fontSize: "18px"
  },
  cardDescription: {
    minHeight: "42px",
    color: "#64748b",
    fontSize: "14px",
    lineHeight: 1.5
  },
  cardFooter: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: "20px",
    paddingTop: "14px",
    borderTop: "1px solid #f1f5f9",
    color: "#64748b",
    fontSize: "12px"
  }
};

export default Boards;
