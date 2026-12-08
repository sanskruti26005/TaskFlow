
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../lib/api";

function JoinBoard() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();

  const [message, setMessage] = useState("Joining board...");
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  const attempted = useRef(false);

  useEffect(() => {
    if (!inviteCode || attempted.current) return;

    attempted.current = true;

    const joinBoard = async () => {
      try {
        const response = await api.post(
          `/boards/join/${inviteCode}`
        );

        const joinedBoard = response.data.board;

        if (!joinedBoard?._id) {
          throw new Error("The server did not return board details.");
        }

        setMessage("Successfully joined the board! Redirecting...");

        navigate(`/boards/${joinedBoard._id}`, {
          replace: true
        });
      } catch (err: any) {
        if (err.response?.status === 401) {
          const returnPath = `/join/${inviteCode}`;

          navigate(
            `/login?redirect=${encodeURIComponent(returnPath)}`,
            { replace: true }
          );
          return;
        }

        setError(true);
        setMessage(
          err.response?.data?.message ||
          err.message ||
          "Unable to join this board. Please try again."
        );
      }
    };

    joinBoard();
  }, [inviteCode, navigate, retry]);

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <h1 style={styles.logo}>TaskFlow</h1>

        <h2 style={styles.heading}>
          Join Board
        </h2>

        <p style={styles.message}>
          {message}
        </p>

        {error && (
          <button
            style={styles.button}
            onClick={() => {
              attempted.current = false;
              setError(false);
              setMessage("Trying to join board...");
              setRetry((value) => value + 1);
            }}
          >
            Try Again
          </button>
        )}

        <button
          style={styles.backButton}
          onClick={() => navigate("/boards")}
        >
          Go to My Boards
        </button>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "20px",
    background: "#f8fafc"
  },
  card: {
    width: "100%",
    maxWidth: "420px",
    padding: "35px",
    boxSizing: "border-box",
    textAlign: "center",
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    boxShadow: "0 5px 20px rgba(0,0,0,0.05)"
  },
  logo: {
    margin: "0 0 25px",
    color: "#4f46e5",
    fontSize: "30px",
    fontWeight: 800
  },
  heading: {
    margin: "0 0 15px",
    color: "#0f172a",
    fontSize: "22px"
  },
  message: {
    color: "#64748b",
    lineHeight: 1.6,
    fontSize: "14px"
  },
  button: {
    width: "100%",
    marginTop: "15px",
    padding: "11px",
    border: "none",
    borderRadius: "7px",
    background: "#4f46e5",
    color: "#ffffff",
    fontWeight: 600,
    cursor: "pointer"
  },
  backButton: {
    width: "100%",
    marginTop: "12px",
    padding: "10px",
    border: "1px solid #e2e8f0",
    borderRadius: "7px",
    background: "#ffffff",
    color: "#475569",
    fontWeight: 600,
    cursor: "pointer"
  }
};

export default JoinBoard;
